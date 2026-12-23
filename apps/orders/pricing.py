"""Server-side pricing. The browser's totals are only a preview; these are the ones that count.

  subtotal  = sum(unit price × quantity), bundle prices already discounted
  discount  = promo code discount on the lines it applies to (percentage, capped, or a fixed amount)
  shipping  = pickup: 0. delivery: the zone's fee, or 0 at/above the zone's (or store's) free-delivery threshold
  tax       = (subtotal − discount) × the store's tax rate
  total     = subtotal − discount + shipping + tax
"""

from collections import defaultdict
from dataclasses import dataclass, field
from decimal import ROUND_HALF_UP, Decimal

from django.conf import settings
from rest_framework.exceptions import ValidationError

from apps.products.models import Bundle, Product

from .models import PromoCode

CENT = Decimal("0.01")
MAX_QUANTITY = 20


def money(value) -> Decimal:
    return Decimal(value).quantize(CENT, rounding=ROUND_HALF_UP)


def store_setting(name: str) -> Decimal:
    return Decimal(str(settings.STORE[name]))


@dataclass
class PricedLine:
    product: Product
    quantity: int
    options: dict
    unit_price: Decimal
    bundle: Bundle | None = None

    @property
    def line_total(self) -> Decimal:
        return money(self.unit_price * self.quantity)


@dataclass
class Quote:
    lines: list[PricedLine]
    subtotal: Decimal
    discount: Decimal
    shipping: Decimal
    tax: Decimal
    total: Decimal
    promo: PromoCode | None = None
    warnings: list[str] = field(default_factory=list)
    fulfilment: str = "delivery"
    zone: object | None = None
    pickup: object | None = None
    currency: str = "USD"

    def as_dict(self) -> dict:
        return {
            "currency": self.currency,
            "fulfilment": self.fulfilment,
            "subtotal": float(self.subtotal),
            "discount": float(self.discount),
            "shipping": float(self.shipping),
            "tax": float(self.tax),
            "total": float(self.total),
            "promoCode": self.promo.code if self.promo else None,
            "warnings": self.warnings,
        }


def find_promo(code: str | None, subtotal: Decimal) -> PromoCode | None:
    """Return the promo for `code`, raising a ValidationError if it can't be used."""
    if not code:
        return None
    promo = (
        PromoCode.objects.select_related("campaign").prefetch_related("products", "categories").filter(code=code.strip().upper()).first()
    )
    if promo is None:
        raise ValidationError({"promo_code": "That code isn't valid."})
    if problem := promo.problem(subtotal):
        raise ValidationError({"promo_code": problem})
    return promo


def _check_options(product: Product, chosen: dict) -> dict:
    available = {o.name: o.values for o in product.options.all()}
    unknown = set(chosen) - set(available)
    if unknown:
        raise ValidationError({"items": f"{product.name} has no option {', '.join(sorted(unknown))}."})
    for name, values in available.items():
        if name not in chosen:
            raise ValidationError({"items": f"Choose a {name} for {product.name}."})
        if chosen[name] not in values:
            raise ValidationError({"items": f"{chosen[name]!r} isn't an available {name} for {product.name}."})
    return {name: chosen[name] for name in available}


def build_quote(
    items: list[dict],
    promo_code: str | None = None,
    products: dict[int, Product] | None = None,
    fulfilment: str = "delivery",
    zone_id: int | None = None,
    pickup_id: int | None = None,
) -> Quote:
    """
    items: [{"product_id": int, "quantity": int, "options": {name: value}, "bundle_id": int | None}]
    products: optional pre-fetched (e.g. row-locked) products keyed by id.
    """
    if not items:
        raise ValidationError({"items": "Your bag is empty."})

    ids = {i["product_id"] for i in items}
    if products is None:
        products = {p.pk: p for p in Product.objects.active().filter(pk__in=ids).select_related("category").prefetch_related("options")}
    missing = ids - set(products)
    if missing:
        raise ValidationError({"items": "Some items in your bag are no longer available. Please remove them and try again."})

    # Bundle discount only applies when every piece of the bundle is ordered with that bundle.
    bundle_ids = {i["bundle_id"] for i in items if i.get("bundle_id")}
    bundles = {
        b.pk: b for b in Bundle.objects.filter(pk__in=bundle_ids, is_active=True).prefetch_related("items")
    }
    ordered_in_bundle: dict[int, set[int]] = defaultdict(set)
    for i in items:
        if i.get("bundle_id"):
            ordered_in_bundle[i["bundle_id"]].add(i["product_id"])

    warnings: list[str] = []
    lines: list[PricedLine] = []
    for i in items:
        product = products[i["product_id"]]
        quantity = i["quantity"]
        if quantity > product.stock:
            raise ValidationError(
                {"items": f"Only {product.stock} of {product.name} left." if product.stock else f"{product.name} is sold out."}
            )
        options = _check_options(product, i.get("options") or {})

        unit_price = product.price
        bundle = bundles.get(i.get("bundle_id"))
        if i.get("bundle_id"):
            needed = {bi.product_id for bi in bundle.items.all()} if bundle else None
            if bundle and product.pk in needed and needed <= ordered_in_bundle[bundle.pk]:
                unit_price = money(product.price * (100 - bundle.discount_percent) / 100)
            else:
                bundle = None
                warnings.append(f"Bundle price no longer applies to {product.name}; charged at the regular price.")
        lines.append(PricedLine(product=product, quantity=quantity, options=options, unit_price=unit_price, bundle=bundle))

    from apps.store.models import StoreSettings

    store = StoreSettings.get()
    subtotal = money(sum((line.line_total for line in lines), Decimal(0)))
    promo = find_promo(promo_code, subtotal)
    discount = promo_discount(promo, lines) if promo else Decimal("0.00")
    after_discount = subtotal - discount
    zone, pickup = resolve_fulfilment(fulfilment, zone_id, pickup_id)
    shipping = delivery_fee(store, fulfilment, zone, after_discount)
    tax = money(after_discount * store.tax_rate)
    total = money(after_discount + shipping + tax)
    return Quote(lines, subtotal, discount, shipping, tax, total, promo, warnings, fulfilment, zone, pickup, store.currency)


__all__ = ["MAX_QUANTITY", "Quote", "build_quote", "find_promo", "money"]


def promo_discount(promo: PromoCode, lines: list[PricedLine]) -> Decimal:
    """The discount a code gives on these lines. Limited codes only count the products or categories they cover."""
    product_ids = {p.pk for p in promo.products.all()}
    category_ids = {c.pk for c in promo.categories.all()}
    if product_ids or category_ids:
        eligible = [
            ln
            for ln in lines
            if ln.product.pk in product_ids or ln.product.category_id in category_ids or ln.product.category.parent_id in category_ids
        ]
    else:
        eligible = lines
    base = money(sum((ln.line_total for ln in eligible), Decimal(0)))
    if base == 0:
        raise ValidationError({"promo_code": "That code doesn't apply to anything in your bag."})
    if promo.discount_type == PromoCode.DiscountType.FIXED:
        return min(money(promo.amount_off or 0), base)
    discount = money(base * (promo.percent_off or 0) / 100)
    if promo.max_discount is not None:
        discount = min(discount, money(promo.max_discount))
    return discount


def delivery_fee(store, fulfilment: str, zone, after_discount: Decimal) -> Decimal:
    if fulfilment == "pickup" or after_discount == 0:
        return Decimal("0.00")
    if zone is None:  # no zones configured: flat fee from settings
        threshold = store.free_shipping_threshold
        flat = money(store_setting("FLAT_SHIPPING"))
        return Decimal("0.00") if threshold is not None and after_discount >= threshold else flat
    threshold = zone.free_over if zone.free_over is not None else store.free_shipping_threshold
    if threshold is not None and after_discount >= threshold:
        return Decimal("0.00")
    return money(zone.fee)


def resolve_fulfilment(fulfilment: str, zone_id=None, pickup_id=None):
    """Check the delivery zone or pickup location the shopper chose. Returns (zone, pickup)."""
    from apps.store.models import DeliveryZone, PickupLocation, StoreSettings

    if fulfilment == "pickup":
        if not StoreSettings.get().allow_pickup:
            raise ValidationError({"fulfilment_method": "Store pickup isn't available right now."})
        pickup = PickupLocation.objects.filter(pk=pickup_id, is_active=True).first() if pickup_id else None
        if pickup is None:
            raise ValidationError({"pickup_location": "Choose where you'll collect your order."})
        return None, pickup
    zones = DeliveryZone.objects.filter(is_active=True)
    if not zones.exists():
        return None, None
    zone = zones.filter(pk=zone_id).first() if zone_id else None
    if zone is None:
        raise ValidationError({"delivery_zone": "Choose your delivery area."})
    return zone, None
