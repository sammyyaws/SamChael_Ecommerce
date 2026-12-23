"""All stock changes go through adjust_stock so each one is recorded as a StockMovement."""

from django.db import transaction
from rest_framework.exceptions import ValidationError

from .models import Product, StockMovement


@transaction.atomic
def adjust_stock(product: Product | int, change: int, reason: str, *, actor=None, order=None, note: str = "") -> StockMovement:
    """Add (positive) or remove (negative) stock. Locks the product row; refuses to go below zero."""
    pk = product.pk if isinstance(product, Product) else product
    locked = Product.objects.select_for_update().get(pk=pk)
    new_stock = locked.stock + change
    if new_stock < 0:
        raise ValidationError({"change": f"{locked.name} only has {locked.stock} in stock."})
    before = locked.stock
    locked.stock = new_stock
    locked.save(update_fields=["stock", "updated_at"])
    if isinstance(product, Product):
        product.stock = new_stock
    movement = StockMovement.objects.create(
        product=locked, change=change, stock_after=new_stock, reason=reason, actor=actor, order=order, note=note[:255]
    )
    _stock_alert(locked, before, new_stock)
    return movement


def _stock_alert(product: Product, before: int, after: int) -> None:
    """Alert staff when stock drops to the low-stock level or runs out."""
    from apps.notifications.services import notify

    if after == 0 < before:
        notify("out_of_stock", f"{product.name} is out of stock", f"SKU {product.sku}", link=f"/admin/products/{product.pk}", module="inventory")
    elif after <= product.low_stock_threshold < before:
        notify(
            "low_stock",
            f"{product.name} is low on stock",
            f"{after} left (alert level {product.low_stock_threshold}). SKU {product.sku}",
            link=f"/admin/products/{product.pk}",
            module="inventory",
        )
