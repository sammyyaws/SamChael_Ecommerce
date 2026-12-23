"""Report builders and CSV / Excel / PDF export.

Each builder returns a Report: a title, column headers and rows of plain values.
"""

import csv
import io
from dataclasses import dataclass, field
from datetime import date
from decimal import Decimal

from django.db.models import Count, DecimalField, F, Max, Q, Sum, Value
from django.db.models.functions import Coalesce, TruncDay, TruncMonth, TruncWeek
from django.http import HttpResponse

from apps.orders.models import Order, OrderItem
from apps.orders.status import NON_SALE_STATUSES
from apps.payments.models import Payment
from apps.products.models import Product, StockMovement
from apps.users.models import User

MONEY = DecimalField(max_digits=14, decimal_places=2)


@dataclass
class Report:
    title: str
    columns: list[str]
    rows: list[list] = field(default_factory=list)
    totals: list | None = None
    subtitle: str = ""

    def as_dict(self):
        clean = lambda v: float(v) if isinstance(v, Decimal) else v.isoformat() if isinstance(v, date) else v  # noqa: E731
        return {
            "title": self.title,
            "subtitle": self.subtitle,
            "columns": self.columns,
            "rows": [[clean(v) for v in r] for r in self.rows],
            "totals": [clean(v) for v in self.totals] if self.totals else None,
        }


TRUNC = {"day": TruncDay, "week": TruncWeek, "month": TruncMonth}


def sales(start, end, interval="day") -> Report:
    orders = Order.objects.filter(created_at__gte=start, created_at__lt=end)
    sale = ~Q(status__in=NON_SALE_STATUSES)
    rows = (
        orders.annotate(period=TRUNC.get(interval, TruncDay)("created_at"))
        .values("period")
        .annotate(
            orders=Count("id", filter=sale),
            gross=Coalesce(Sum("subtotal", filter=sale), Value(0, output_field=MONEY)),
            discounts=Coalesce(Sum("discount", filter=sale), Value(0, output_field=MONEY)),
            delivery=Coalesce(Sum("shipping", filter=sale), Value(0, output_field=MONEY)),
            tax=Coalesce(Sum("tax", filter=sale), Value(0, output_field=MONEY)),
            revenue=Coalesce(Sum("total", filter=sale), Value(0, output_field=MONEY)),
            cancelled=Count("id", filter=Q(status=Order.Status.CANCELLED)),
            refunded=Coalesce(Sum("amount_refunded"), Value(0, output_field=MONEY)),
        )
        .order_by("period")
    )
    r = Report(f"Sales by {interval}", ["Period", "Orders", "Gross sales", "Discounts", "Delivery", "Tax", "Revenue", "Cancelled", "Refunded"])
    for x in rows:
        r.rows.append([x["period"].date(), x["orders"], x["gross"], x["discounts"], x["delivery"], x["tax"], x["revenue"], x["cancelled"], x["refunded"]])
    r.totals = ["Total"] + [sum(row[i] for row in r.rows) for i in range(1, 9)] if r.rows else None
    return r


def orders_report(start, end) -> Report:
    r = Report("Orders", ["Reference", "Date", "Customer", "Email", "Status", "Fulfilment", "Payment", "Paid", "Items", "Total"])
    qs = Order.objects.filter(created_at__gte=start, created_at__lt=end).annotate(n=Coalesce(Sum("items__quantity"), 0)).order_by("-created_at")
    for o in qs:
        r.rows.append([o.reference, o.created_at.date(), o.full_name, o.email, o.get_status_display(), o.get_fulfilment_method_display(), o.get_payment_method_display(), o.get_payment_status_display(), o.n, o.total])
    return r


def products_report(start, end) -> Report:
    """Best and least sellers: every non-archived product, including ones that sold nothing."""
    sold = OrderItem.objects.filter(order__created_at__gte=start, order__created_at__lt=end).exclude(order__status__in=NON_SALE_STATUSES)
    by_product = {x["product"]: x for x in sold.values("product").annotate(units=Sum("quantity"), revenue=Sum("line_total"))}
    r = Report("Product sales", ["Product", "SKU", "Category", "Units sold", "Revenue", "In stock"])
    rows = []
    for p in Product.objects.filter(is_archived=False).select_related("category"):
        x = by_product.get(p.pk, {})
        rows.append([p.name, p.sku, str(p.category), x.get("units") or 0, x.get("revenue") or Decimal("0.00"), p.stock])
    r.rows = sorted(rows, key=lambda row: (-row[3], -row[4], row[0]))
    return r


def inventory_report(start=None, end=None) -> Report:
    r = Report("Inventory", ["Product", "SKU", "Stock", "Alert at", "Status", "Unit cost", "Value at cost", "Price", "Value at retail"])
    for p in Product.objects.filter(is_archived=False).order_by("stock", "name"):
        cost = p.cost_price if p.cost_price is not None else p.price
        r.rows.append([p.name, p.sku, p.stock, p.low_stock_threshold, {"ok": "In stock", "low": "Low", "out": "Out"}[p.stock_status], p.cost_price, cost * p.stock, p.price, p.price * p.stock])
    r.totals = ["Total", "", sum(x[2] for x in r.rows), "", "", "", sum(x[6] for x in r.rows), "", sum(x[8] for x in r.rows)]
    if start and end:
        moves = StockMovement.objects.filter(created_at__gte=start, created_at__lt=end).values("reason").annotate(units=Sum("change"))
        r.subtitle = "Movements in period: " + ", ".join(f"{m['reason']} {m['units']:+d}" for m in moves) if moves else ""
    return r


def customers_report(start, end) -> Report:
    in_range = Q(orders__created_at__gte=start, orders__created_at__lt=end) & ~Q(orders__status__in=NON_SALE_STATUSES)
    qs = (
        User.objects.filter(is_staff=False, is_superuser=False)
        .annotate(
            orders_in_period=Count("orders", filter=in_range, distinct=True),
            spent_in_period=Coalesce(Sum("orders__total", filter=in_range), Value(0, output_field=MONEY)),
            last_order=Max("orders__created_at"),
        )
        .order_by("-spent_in_period", "-date_joined")
    )
    r = Report("Customer activity", ["Customer", "Email", "Joined", "Last sign in", "Orders in period", "Spent in period", "Last order", "Active"])
    for u in qs:
        r.rows.append([u.full_name, u.email, u.date_joined.date(), u.last_login.date() if u.last_login else "", u.orders_in_period, u.spent_in_period, u.last_order.date() if u.last_order else "", "Yes" if u.is_active else "No"])
    return r


def payments_report(start, end) -> Report:
    r = Report("Payments", ["Reference", "Date", "Order", "Type", "Provider", "Method", "Status", "Amount", "Recorded by"])
    for p in Payment.objects.filter(created_at__gte=start, created_at__lt=end).select_related("order", "recorded_by"):
        r.rows.append([p.reference, p.created_at.date(), p.order.reference, p.get_kind_display(), p.get_provider_display(), p.method, p.get_status_display(), p.amount if p.kind == "charge" else -p.amount, p.recorded_by.email if p.recorded_by_id else ""])
    ok = [row for row in r.rows if row[6] == "Successful"]
    r.totals = ["Net received", "", "", "", "", "", "", sum(row[7] for row in ok), ""] if ok else None
    return r


def delivery_report(start, end) -> Report:
    r = Report("Delivery & pickup", ["Order", "Placed", "Method", "Area / location", "Rider", "Status", "Failed attempts", "Completed", "Received / collected by"])
    qs = Order.objects.filter(created_at__gte=start, created_at__lt=end).select_related("rider").order_by("-created_at")
    for o in qs:
        done = o.delivered_at or o.collected_at
        r.rows.append([o.reference, o.created_at.date(), o.get_fulfilment_method_display(), o.delivery_zone_name or o.pickup_location_name, str(o.rider) if o.rider_id else "", o.get_status_display(), o.failed_deliveries, done.date() if done else "", o.received_by or o.collected_by])
    return r


def refunds_report(start, end) -> Report:
    r = Report("Refunds", ["Refund", "Date", "Order", "Customer", "Provider", "Status", "Amount", "Note", "By"])
    for p in Payment.objects.filter(kind=Payment.Kind.REFUND, created_at__gte=start, created_at__lt=end).select_related("order", "recorded_by"):
        r.rows.append([p.reference, p.created_at.date(), p.order.reference, p.order.full_name, p.get_provider_display(), p.get_status_display(), p.amount, p.note, p.recorded_by.email if p.recorded_by_id else ""])
    r.totals = ["Total", "", "", "", "", "", sum(x[6] for x in r.rows), "", ""] if r.rows else None
    return r


REPORTS = {
    "sales": ("Sales", sales),
    "orders": ("Orders", orders_report),
    "products": ("Best & least sellers", products_report),
    "inventory": ("Inventory", inventory_report),
    "customers": ("Customer activity", customers_report),
    "payments": ("Payments", payments_report),
    "delivery": ("Delivery & pickup", delivery_report),
    "refunds": ("Refunds", refunds_report),
}


def _cell(v):
    if isinstance(v, Decimal):
        return float(v)
    return "" if v is None else v


def export(report: Report, fmt: str, filename: str) -> HttpResponse:
    rows = report.rows + ([report.totals] if report.totals else [])
    if fmt == "csv":
        buf = io.StringIO()
        w = csv.writer(buf)
        w.writerow(report.columns)
        for row in rows:
            w.writerow([_cell(v) for v in row])
        response = HttpResponse(buf.getvalue(), content_type="text/csv")
    elif fmt == "xlsx":
        from openpyxl import Workbook
        from openpyxl.styles import Font

        wb = Workbook()
        ws = wb.active
        ws.title = report.title[:31]
        ws.append(report.columns)
        for c in ws[1]:
            c.font = Font(bold=True)
        for row in rows:
            ws.append([_cell(v) for v in row])
        if report.totals:
            for c in ws[ws.max_row]:
                c.font = Font(bold=True)
        for col in ws.columns:
            ws.column_dimensions[col[0].column_letter].width = min(40, max(10, *(len(str(c.value or "")) + 2 for c in col)))
        buf = io.BytesIO()
        wb.save(buf)
        response = HttpResponse(buf.getvalue(), content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
    elif fmt == "pdf":
        from reportlab.lib import colors
        from reportlab.lib.pagesizes import A4, landscape
        from reportlab.lib.styles import getSampleStyleSheet
        from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

        buf = io.BytesIO()
        doc = SimpleDocTemplate(buf, pagesize=landscape(A4), leftMargin=28, rightMargin=28, topMargin=28, bottomMargin=28, title=report.title)
        styles = getSampleStyleSheet()
        story = [Paragraph(report.title, styles["Title"])]
        if report.subtitle:
            story.append(Paragraph(report.subtitle, styles["Normal"]))
        story.append(Spacer(1, 8))
        body = [[str(_cell(v)) if not isinstance(_cell(v), float) else f"{_cell(v):,.2f}" for v in row] for row in rows]
        table = Table([report.columns] + body, repeatRows=1)
        style = [
            ("FONTSIZE", (0, 0), (-1, -1), 7.5),
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#261209")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F5F3F0")]),
            ("GRID", (0, 0), (-1, -1), 0.25, colors.HexColor("#D3C3BD")),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ]
        if report.totals:
            style.append(("FONTNAME", (0, -1), (-1, -1), "Helvetica-Bold"))
        table.setStyle(TableStyle(style))
        story.append(table)
        doc.build(story)
        response = HttpResponse(buf.getvalue(), content_type="application/pdf")
    else:
        raise ValueError(fmt)
    response["Content-Disposition"] = f'attachment; filename="{filename}.{fmt}"'
    return response
