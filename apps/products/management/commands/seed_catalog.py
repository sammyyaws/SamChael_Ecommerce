"""Load the demo catalogue (the same data the frontend uses as mocks). Safe to run more than once."""

import json
from datetime import datetime, timezone
from decimal import Decimal
from pathlib import Path

from django.core.management.base import BaseCommand
from django.db import transaction

from apps.products.models import (
    Bundle,
    BundleItem,
    Category,
    FilterGroup,
    FilterOption,
    Product,
    ProductAttribute,
    ProductImage,
    ProductOption,
    Review,
)

SEED_FILE = Path(__file__).resolve().parents[2] / "seed" / "catalog.json"


class Command(BaseCommand):
    help = "Create or update the demo catalogue: categories, products, filters, bundles, reviews and a WELCOME10 promo code."

    def add_arguments(self, parser):
        parser.add_argument("--stock", type=int, default=25, help="Stock level for each product (default 25).")
        parser.add_argument("--no-delivery", action="store_true", help="Don't add the demo delivery zones and pickup point.")

    @transaction.atomic
    def handle(self, *args, stock, no_delivery=False, **options):
        data = json.loads(SEED_FILE.read_text())

        for i, c in enumerate(data["categories"]):
            Category.objects.update_or_create(
                slug=c["slug"],
                defaults={"name": c["name"], "tagline": c["tagline"], "vertical": c["vertical"], "image_url": c["image"], "position": i},
            )

        for p in data["products"]:
            badge = p.get("badge") or {}
            product, _ = Product.objects.update_or_create(
                slug=p["slug"],
                defaults={
                    "category": Category.objects.get(slug=p["category"]),
                    "name": p["name"],
                    "sku": p["sku"],
                    "specs": p["specs"],
                    "description": p["description"],
                    "price": Decimal(str(p["price"])),
                    "compare_at_price": Decimal(str(p["compareAtPrice"])) if p.get("compareAtPrice") else None,
                    "stock": stock if p.get("inStock", True) else 0,
                    "video_url": p["videoUrl"] if str(p.get("videoUrl", "")).startswith("http") else "",
                    "badge_label": badge.get("label", ""),
                    "badge_tone": badge.get("tone", "neutral"),
                    "popularity": p.get("popularity", 0),
                },
            )
            if p.get("createdAt"):
                created = datetime.fromisoformat(p["createdAt"]).replace(tzinfo=timezone.utc)
                Product.objects.filter(pk=product.pk).update(created_at=created)

            product.images.all().delete()
            ProductImage.objects.bulk_create(
                ProductImage(product=product, image_url=url, alt=product.name, position=i) for i, url in enumerate(p["images"])
            )
            product.options.all().delete()
            ProductOption.objects.bulk_create(
                ProductOption(product=product, name=o["name"], values=o["values"], display=o.get("display", "pills"), position=i)
                for i, o in enumerate(p.get("options", []))
            )
            product.attributes.all().delete()
            ProductAttribute.objects.bulk_create(
                ProductAttribute(product=product, key=key, value=v)
                for key, value in p.get("attributes", {}).items()
                for v in (value if isinstance(value, list) else [value])
            )

        for vertical, groups in data["filterGroups"].items():
            for i, g in enumerate(groups):
                group, _ = FilterGroup.objects.update_or_create(
                    vertical=vertical, key=g["id"], defaults={"label": g["label"], "type": g["type"], "position": i}
                )
                group.options.all().delete()
                FilterOption.objects.bulk_create(
                    FilterOption(group=group, value=o["value"], label=o["label"], position=j) for j, o in enumerate(g["options"])
                )

        for i, b in enumerate(data["bundles"]):
            bundle, _ = Bundle.objects.update_or_create(
                title=b["title"],
                defaults={"eyebrow": b["eyebrow"], "description": b["description"], "discount_percent": b["discountPercent"], "position": i},
            )
            bundle.items.all().delete()
            BundleItem.objects.bulk_create(
                BundleItem(bundle=bundle, product=Product.objects.get(slug=slug), position=j) for j, slug in enumerate(b["productSlugs"])
            )

        for r in data["reviews"]:
            Review.objects.update_or_create(
                product=Product.objects.get(slug=r["productSlug"]),
                author_name=r["author"],
                body=r["body"],
                defaults={
                    "location": r.get("location", ""),
                    "variant": r.get("variant", ""),
                    "rating": r["rating"],
                    "image_url": r.get("image", ""),
                    "is_approved": True,
                },
            )

        from apps.orders.models import PromoCode
        from apps.store.models import DeliveryZone, PickupLocation, StoreSettings

        PromoCode.objects.get_or_create(code="WELCOME10", defaults={"percent_off": 10})
        StoreSettings.get()
        if no_delivery:
            self.stdout.write(self.style.SUCCESS("Seeded catalogue (no delivery zones)."))
            return
        # Demo delivery options: edit or replace them under Delivery & Pickup in the dashboard.
        for i, (name, fee, days) in enumerate([("Accra & Tema", "30.00", "1–2 business days"), ("Kumasi", "50.00", "2–3 business days"), ("Rest of Ghana", "70.00", "3–5 business days")]):
            DeliveryZone.objects.get_or_create(name=name, defaults={"fee": Decimal(fee), "estimated_days": days, "position": i})
        PickupLocation.objects.get_or_create(
            name="SamChael Studio (demo)",
            defaults={"address": "Set your real address in the dashboard", "city": "Accra", "opening_hours": "Mon–Sat 10am–6pm"},
        )

        self.stdout.write(
            self.style.SUCCESS(
                f"Seeded {Category.objects.count()} categories, {Product.objects.count()} products, "
                f"{FilterGroup.objects.count()} filter groups, {Bundle.objects.count()} bundles, {Review.objects.count()} reviews."
            )
        )
