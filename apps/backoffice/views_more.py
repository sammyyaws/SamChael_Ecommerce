"""Admin API for promotions, reviews, website content, support and reports."""

from django.db.models import Avg, Count, Q
from django.utils import timezone
from rest_framework import mixins, serializers
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.content.models import FAQ, Announcement, Banner, Page
from apps.orders.models import Campaign, PromoCode
from apps.products.models import Category, Product, Review
from apps.support.models import Ticket, TicketMessage

from . import reports
from .audit import record
from .views import AdminViewMixin, AdminViewSet, parse_range
from .views_ops import CrudViewSet

# ---------- Promotions ----------


class CampaignSerializer(serializers.ModelSerializer):
    code_count = serializers.IntegerField(read_only=True, default=0)
    uses = serializers.IntegerField(read_only=True, default=0)
    running = serializers.SerializerMethodField()

    class Meta:
        model = Campaign
        fields = ["id", "name", "description", "starts_at", "ends_at", "is_active", "running", "code_count", "uses", "created_at"]

    def get_running(self, obj):
        return obj.is_running()


class CampaignViewSet(CrudViewSet):
    module = "promotions"
    label = "campaign"
    serializer_class = CampaignSerializer

    def get_queryset(self):
        from django.db.models import Sum

        return Campaign.objects.annotate(code_count=Count("codes"), uses=Sum("codes__times_used"))


class PromoCodeSerializer(serializers.ModelSerializer):
    summary = serializers.CharField(read_only=True)
    campaign_name = serializers.CharField(source="campaign.name", read_only=True, default=None)
    products = serializers.PrimaryKeyRelatedField(many=True, queryset=Product.objects.all(), required=False)
    categories = serializers.PrimaryKeyRelatedField(many=True, queryset=Category.objects.all(), required=False)
    status = serializers.SerializerMethodField()

    class Meta:
        model = PromoCode
        fields = [
            "id",
            "code",
            "description",
            "campaign",
            "campaign_name",
            "discount_type",
            "percent_off",
            "amount_off",
            "max_discount",
            "min_subtotal",
            "products",
            "categories",
            "starts_at",
            "ends_at",
            "max_uses",
            "times_used",
            "is_active",
            "summary",
            "status",
        ]
        read_only_fields = ["times_used"]

    def get_status(self, obj):
        problem = obj.problem(obj.min_subtotal)
        return "active" if not problem else "used_up" if "fully used" in problem else "inactive"

    def validate_code(self, value):
        value = value.strip().upper()
        if not value.replace("-", "").replace("_", "").isalnum():
            raise serializers.ValidationError("Use letters, numbers, - or _ only.")
        if PromoCode.objects.exclude(pk=getattr(self.instance, "pk", None)).filter(code=value).exists():
            raise serializers.ValidationError("That code already exists.")
        return value

    def validate(self, attrs):
        kind = attrs.get("discount_type", getattr(self.instance, "discount_type", "percent"))
        percent = attrs.get("percent_off", getattr(self.instance, "percent_off", None))
        amount = attrs.get("amount_off", getattr(self.instance, "amount_off", None))
        if kind == "percent" and not percent:
            raise serializers.ValidationError({"percent_off": "Enter the percentage (1–90)."})
        if kind == "fixed" and not amount:
            raise serializers.ValidationError({"amount_off": "Enter the amount."})
        starts, ends = attrs.get("starts_at", getattr(self.instance, "starts_at", None)), attrs.get("ends_at", getattr(self.instance, "ends_at", None))
        if starts and ends and ends <= starts:
            raise serializers.ValidationError({"ends_at": "The end must be after the start."})
        return attrs


class PromoCodeViewSet(CrudViewSet):
    module = "promotions"
    label = "promo code"
    serializer_class = PromoCodeSerializer

    def get_queryset(self):
        qs = PromoCode.objects.select_related("campaign").prefetch_related("products", "categories")
        if c := self.request.query_params.get("campaign"):
            qs = qs.filter(campaign_id=c)
        return qs.order_by("-id")


# ---------- Reviews ----------


class AdminReviewSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source="product.name", read_only=True)
    product_slug = serializers.CharField(source="product.slug", read_only=True)
    user_email = serializers.EmailField(source="user.email", read_only=True, default=None)
    replied_by_email = serializers.EmailField(source="replied_by.email", read_only=True, default=None)
    image_src = serializers.SerializerMethodField()

    class Meta:
        model = Review
        fields = [
            "id",
            "product",
            "product_name",
            "product_slug",
            "author_name",
            "user_email",
            "location",
            "variant",
            "rating",
            "body",
            "image_src",
            "is_approved",
            "is_verified_purchase",
            "moderation_note",
            "reply",
            "replied_at",
            "replied_by_email",
            "created_at",
        ]
        read_only_fields = [f for f in fields if f not in ("is_approved", "moderation_note")]

    def get_image_src(self, obj):
        return obj.image_src(self.context.get("request")) or None


class ReviewAdminViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.UpdateModelMixin, mixins.DestroyModelMixin, AdminViewSet):
    """GET /api/admin/reviews/?status=pending|approved|hidden&rating=&product=&q="""

    module = "reviews"
    serializer_class = AdminReviewSerializer
    http_method_names = ["get", "post", "patch", "delete"]

    def get_queryset(self):
        qs = Review.objects.select_related("product", "user", "replied_by")
        p = self.request.query_params
        st = p.get("status")
        if st == "pending":
            qs = qs.filter(is_approved=False, moderation_note="")
        elif st == "approved":
            qs = qs.filter(is_approved=True)
        elif st == "hidden":
            qs = qs.filter(is_approved=False).exclude(moderation_note="")
        if rating := p.get("rating"):
            qs = qs.filter(rating=rating)
        if product := p.get("product"):
            qs = qs.filter(product_id=product)
        if q := p.get("q", "").strip():
            qs = qs.filter(Q(body__icontains=q) | Q(author_name__icontains=q) | Q(product__name__icontains=q))
        return qs.order_by("-created_at")

    def perform_update(self, serializer):
        review = serializer.save()
        state = "Approved" if review.is_approved else "Hid"
        record(self.request, "moderate", "reviews", f"{state} a {review.rating}-star review on {review.product.name}", obj=review, changes={"note": review.moderation_note})

    def perform_destroy(self, instance):
        record(self.request, "delete", "reviews", f"Deleted a {instance.rating}-star review on {instance.product.name} by {instance.author_name}")
        instance.delete()

    @action(detail=True, methods=["post"])
    def reply(self, request, pk=None):
        review = self.get_object()
        text = str(request.data.get("reply", "")).strip()
        review.reply = text[:2000]
        review.replied_at = timezone.now() if text else None
        review.replied_by = request.user if text else None
        review.save(update_fields=["reply", "replied_at", "replied_by"])
        record(request, "reply", "reviews", f"{'Replied to' if text else 'Removed reply on'} a review of {review.product.name}", obj=review)
        return Response(self.get_serializer(review).data)

    @action(detail=False, methods=["get"])
    def stats(self, request):
        """Rating statistics per product (approved reviews only)."""
        rows = (
            Review.objects.filter(is_approved=True)
            .values("product", "product__name")
            .annotate(
                count=Count("id"),
                average=Avg("rating"),
                five=Count("id", filter=Q(rating=5)),
                four=Count("id", filter=Q(rating=4)),
                three=Count("id", filter=Q(rating=3)),
                two=Count("id", filter=Q(rating=2)),
                one=Count("id", filter=Q(rating=1)),
            )
            .order_by("-count")
        )
        pending = Review.objects.filter(is_approved=False, moderation_note="").count()
        return Response({"pending": pending, "products": [{**r, "average": round(r["average"], 2)} for r in rows]})


# ---------- Website content ----------


class AnnouncementSerializer(serializers.ModelSerializer):
    class Meta:
        model = Announcement
        fields = ["id", "message", "link", "is_active", "starts_at", "ends_at", "position"]


class AnnouncementViewSet(CrudViewSet):
    module = "content"
    label = "announcement"
    serializer_class = AnnouncementSerializer
    queryset = Announcement.objects.all()


class BannerSerializer(serializers.ModelSerializer):
    image_src = serializers.SerializerMethodField()
    stats = serializers.JSONField(required=False)

    class Meta:
        model = Banner
        fields = [
            "id",
            "placement",
            "eyebrow",
            "title",
            "subtitle",
            "image",
            "image_url",
            "image_src",
            "image_alt",
            "cta_label",
            "cta_link",
            "secondary_label",
            "secondary_link",
            "stats",
            "is_active",
            "starts_at",
            "ends_at",
            "position",
        ]
        extra_kwargs = {"image": {"write_only": True, "required": False}}

    def get_image_src(self, obj):
        return obj.image_src(self.context.get("request")) or None

    def validate_stats(self, value):
        if isinstance(value, str):
            import json

            try:
                value = json.loads(value or "[]")
            except ValueError:
                raise serializers.ValidationError("Invalid stats.")
        if not isinstance(value, list) or not all(isinstance(s, dict) and {"value", "label"} <= set(s) for s in value):
            raise serializers.ValidationError('Use a list like [{"value": "30 Days", "label": "Easy returns"}].')
        return value[:4]


class BannerViewSet(CrudViewSet):
    module = "content"
    label = "banner"
    serializer_class = BannerSerializer
    queryset = Banner.objects.all()
    parser_classes = [JSONParser, MultiPartParser, FormParser]


class PageSerializer(serializers.ModelSerializer):
    slug = serializers.SlugField(required=False, allow_blank=True)

    class Meta:
        model = Page
        fields = ["id", "slug", "title", "summary", "body", "is_published", "show_in_footer", "position", "updated_at"]

    def validate(self, attrs):
        from django.utils.text import slugify

        if not attrs.get("slug") and not self.instance:
            attrs["slug"] = slugify(attrs.get("title", ""))[:50]
        slug = attrs.get("slug")
        if slug and Page.objects.exclude(pk=getattr(self.instance, "pk", None)).filter(slug=slug).exists():
            raise serializers.ValidationError({"slug": "Another page already uses this URL."})
        return attrs


class PageViewSet(CrudViewSet):
    module = "content"
    label = "page"
    serializer_class = PageSerializer
    queryset = Page.objects.all()


class FAQSerializer(serializers.ModelSerializer):
    class Meta:
        model = FAQ
        fields = ["id", "question", "answer", "category", "is_published", "position"]


class FAQViewSet(CrudViewSet):
    module = "content"
    label = "FAQ"
    serializer_class = FAQSerializer
    queryset = FAQ.objects.all()


# ---------- Support ----------


class TicketSerializer(serializers.ModelSerializer):
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    category_label = serializers.CharField(source="get_category_display", read_only=True)
    assigned_to_email = serializers.EmailField(source="assigned_to.email", read_only=True, default=None)
    message_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Ticket
        fields = [
            "id",
            "reference",
            "name",
            "email",
            "phone",
            "order_reference",
            "category",
            "category_label",
            "subject",
            "status",
            "status_label",
            "assigned_to",
            "assigned_to_email",
            "message_count",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [f for f in fields if f not in ("status", "assigned_to", "category")]

    def validate_assigned_to(self, user):
        if user and not user.is_staff:
            raise serializers.ValidationError("Assign to a staff member.")
        return user


class TicketViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.UpdateModelMixin, AdminViewSet):
    """GET /api/admin/support/?status=&category=&q=&mine=true"""

    module = "support"
    serializer_class = TicketSerializer
    lookup_field = "reference"
    http_method_names = ["get", "post", "patch"]

    def get_queryset(self):
        qs = Ticket.objects.select_related("assigned_to").annotate(message_count=Count("messages"))
        p = self.request.query_params
        if st := p.get("status"):
            qs = qs.filter(status=st)
        elif p.get("open") == "true":
            qs = qs.exclude(status=Ticket.Status.RESOLVED)
        if cat := p.get("category"):
            qs = qs.filter(category=cat)
        if p.get("mine") == "true":
            qs = qs.filter(assigned_to=self.request.user)
        if q := p.get("q", "").strip():
            qs = qs.filter(Q(reference__icontains=q) | Q(subject__icontains=q) | Q(email__icontains=q) | Q(name__icontains=q) | Q(order_reference__icontains=q))
        return qs.order_by("-updated_at", "-id")

    def get_object(self):
        self.kwargs["reference"] = self.kwargs["reference"].upper()
        return super().get_object()

    def retrieve(self, request, *args, **kwargs):
        t = self.get_object()
        return Response(
            {
                **self.get_serializer(t).data,
                "messages": [
                    {
                        "id": m.id,
                        "from_customer": m.from_customer,
                        "internal": m.internal,
                        "author": m.author.email if m.author_id else t.name,
                        "body": m.body,
                        "created_at": m.created_at,
                    }
                    for m in t.messages.select_related("author")
                ],
            }
        )

    def perform_update(self, serializer):
        t = serializer.save()
        record(self.request, "update", "support", f"Updated {t.reference}: {t.get_status_display()}", obj=t)

    @action(detail=True, methods=["post"])
    def reply(self, request, reference=None):
        """Reply to the customer by email, or add an internal note."""
        from apps.notifications.services import _mail
        from apps.store.models import StoreSettings

        t = self.get_object()
        body = str(request.data.get("body", "")).strip()
        internal = bool(request.data.get("internal"))
        if not body:
            raise ValidationError({"body": "Write a message."})
        TicketMessage.objects.create(ticket=t, author=request.user, from_customer=False, internal=internal, body=body[:5000])
        if not internal:
            store = StoreSettings.get()
            _mail(f"Re: {t.subject} · {t.reference}", f"Hi {t.name.split()[0]},\n\n{body}\n\n{request.user.first_name or store.store_name}\n{store.store_name}", [t.email])
            if t.status == Ticket.Status.OPEN:
                t.status = Ticket.Status.IN_PROGRESS
        if not t.assigned_to_id:
            t.assigned_to = request.user
        t.save()
        record(request, "reply" if not internal else "note", "support", f"{'Replied to' if not internal else 'Added a note on'} {t.reference}", obj=t)
        return self.retrieve(request, reference=reference)


# ---------- Reports ----------


class ReportView(AdminViewMixin, APIView):
    """GET /api/admin/reports/<kind>/?from=&to=&interval=day|week|month&export=csv|xlsx|pdf (no export: JSON)

    (Not ?format=, which Django REST Framework reserves for choosing its own renderer.)"""

    module = "reports"

    def get(self, request, kind):
        if kind not in reports.REPORTS:
            raise ValidationError({"detail": f"Unknown report. Use one of: {', '.join(reports.REPORTS)}."})
        start, end, start_dt, end_dt = parse_range(request)
        builder = reports.REPORTS[kind][1]
        report = builder(start_dt, end_dt, request.query_params.get("interval", "day")) if kind == "sales" else builder(start_dt, end_dt)
        report.subtitle = (report.subtitle + " · " if report.subtitle else "") + f"{start:%d %b %Y} – {end:%d %b %Y}"
        fmt = request.query_params.get("export", "")
        if not fmt:
            return Response(report.as_dict())
        if fmt not in ("csv", "xlsx", "pdf"):
            raise ValidationError({"export": "Use csv, xlsx or pdf."})
        record(request, "export", "reports", f"Exported {report.title} ({fmt.upper()}) for {start} to {end}")
        return reports.export(report, fmt, f"samchael-{kind}-{start}-to-{end}")


class ReportListView(AdminViewMixin, APIView):
    module = "reports"

    def get(self, request):
        return Response([{"key": k, "label": v[0]} for k, v in reports.REPORTS.items()])
