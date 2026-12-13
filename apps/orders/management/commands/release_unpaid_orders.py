"""Cancel unpaid orders older than N hours and put their stock back.

Only turn this on (e.g. as an hourly cron job) once payments are live; until then every order is unpaid.
"""

from datetime import timedelta

from django.core.management.base import BaseCommand
from django.utils import timezone

from apps.orders.models import Order
from apps.orders.status import change_status


class Command(BaseCommand):
    help = "Cancel pending, unpaid orders older than --hours and release their reserved stock."

    def add_arguments(self, parser):
        parser.add_argument("--hours", type=int, required=True, help="Age in hours after which unpaid orders are cancelled.")
        parser.add_argument("--dry-run", action="store_true")

    def handle(self, *args, hours, dry_run, **options):
        cutoff = timezone.now() - timedelta(hours=hours)
        stale = Order.objects.filter(status=Order.Status.PENDING, payment_status=Order.PaymentStatus.UNPAID, created_at__lt=cutoff)
        count = 0
        for order in stale:
            if not dry_run:
                change_status(order, Order.Status.CANCELLED, note=f"Unpaid after {hours} hours; stock released automatically")
            count += 1
        self.stdout.write(self.style.SUCCESS(f"{'Would cancel' if dry_run else 'Cancelled'} {count} unpaid orders."))
