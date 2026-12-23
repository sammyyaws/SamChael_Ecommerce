"""Cancel card and Mobile Money orders that were never paid, and put their stock back.

Run it on a schedule (e.g. hourly) once Paystack is live. Cash on delivery and pay-at-pickup orders are
never touched: they are unpaid until the customer pays in person.
"""

from datetime import timedelta

from django.core.management.base import BaseCommand
from django.utils import timezone

from apps.orders.models import Order
from apps.orders.status import change_status
from apps.store.models import StoreSettings


class Command(BaseCommand):
    help = "Cancel online (card/MoMo) orders left unpaid too long and release their reserved stock."

    def add_arguments(self, parser):
        parser.add_argument("--hours", type=int, help="Override the store setting 'Release unpaid online orders after'.")
        parser.add_argument("--dry-run", action="store_true")

    def handle(self, *args, hours=None, dry_run=False, **options):
        hours = hours or StoreSettings.get().unpaid_order_hours
        cutoff = timezone.now() - timedelta(hours=hours)
        stale = Order.objects.filter(
            status=Order.Status.PENDING,
            payment_method__in=Order.ONLINE_METHODS,
            payment_status__in=[Order.PaymentStatus.UNPAID, Order.PaymentStatus.PENDING, Order.PaymentStatus.FAILED],
            created_at__lt=cutoff,
        )
        count = 0
        for order in stale:
            if not dry_run:
                change_status(order, Order.Status.CANCELLED, note=f"Not paid within {hours} hours; stock released automatically")
            count += 1
        self.stdout.write(self.style.SUCCESS(f"{'Would cancel' if dry_run else 'Cancelled'} {count} unpaid online orders."))
