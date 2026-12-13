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
    locked.stock = new_stock
    locked.save(update_fields=["stock", "updated_at"])
    if isinstance(product, Product):
        product.stock = new_stock
    return StockMovement.objects.create(
        product=locked, change=change, stock_after=new_stock, reason=reason, actor=actor, order=order, note=note[:255]
    )
