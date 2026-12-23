"""Admin dashboard serializers. The admin API uses snake_case keys both ways."""

import secrets

from django.contrib.auth import get_user_model
from django.db import transaction
from django.utils.text import slugify
from rest_framework import serializers

from apps.orders.models import Order
from apps.orders.status import allowed_next
from apps.products.models import Category, Product, ProductAttribute, ProductImage, ProductOption, StockMovement
from apps.users.roles import LEVELS, MODULES, ROLE_ACCESS, Role, access_for

from .models import ActivityLog

User = get_user_model()


def unique_slug(model, base: str, exclude_pk=None) -> str:
    base = slugify(base)[:160] or "item"
    slug, n = base, 2
    qs = model.objects.exclude(pk=exclude_pk) if exclude_pk else model.objects.all()
    while qs.filter(slug=slug).exists():
        slug, n = f"{base}-{n}", n + 1
    return slug


def generate_sku(category: Category) -> str:
    prefix = {"wigs": "WG", "jewelry": "JW", "bags": "BG"}.get(category.vertical, "PR")
    while True:
        sku = f"SC-{prefix}-{secrets.token_hex(3).upper()}"
        if not Product.objects.filter(sku=sku).exists():
            return sku


# ---------- Categories ----------


class AdminCategorySerializer(serializers.ModelSerializer):
    slug = serializers.SlugField(required=False, allow_blank=True)
    image_src = serializers.SerializerMethodField()
    parent_name = serializers.CharField(source="parent.name", read_only=True, default=None)
    product_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Category
        fields = [
            "id",
            "name",
            "slug",
            "tagline",
            "vertical",
            "parent",
            "parent_name",
            "image",
            "image_url",
            "image_src",
            "position",
            "is_active",
            "product_count",
        ]
        extra_kwargs = {"image": {"write_only": True, "required": False}, "vertical": {"required": False}}

    def get_image_src(self, obj):
        return obj.image_src(self.context.get("request"))

    def validate(self, attrs):
        parent = attrs.get("parent", getattr(self.instance, "parent", None))
        if parent:
            if self.instance and parent.pk == self.instance.pk:
                raise serializers.ValidationError({"parent": "A category can't be its own parent."})
            if parent.parent_id:
                raise serializers.ValidationError({"parent": "Subcategories can only be one level deep."})
            if self.instance and self.instance.children.exists():
                raise serializers.ValidationError({"parent": "This category has subcategories, so it can't become one."})
            attrs["vertical"] = parent.vertical
        elif not attrs.get("vertical") and not self.instance:
            raise serializers.ValidationError({"vertical": "Choose a section for a top-level category."})
        return attrs

    def create(self, data):
        data["slug"] = data.get("slug") or unique_slug(Category, data["name"])
        return super().create(data)

    def update(self, instance, data):
        if "slug" in data and not data["slug"]:
            data["slug"] = unique_slug(Category, data.get("name", instance.name), exclude_pk=instance.pk)
        category = super().update(instance, data)
        # Subcategories follow their parent's section.
        category.children.exclude(vertical=category.vertical).update(vertical=category.vertical)
        return category


# ---------- Products ----------


class AdminImageSerializer(serializers.ModelSerializer):
    src = serializers.SerializerMethodField()

    class Meta:
        model = ProductImage
        fields = ["id", "src", "image_url", "alt", "position"]

    def get_src(self, obj):
        return obj.image_src(self.context.get("request"))


class OptionSerializer(serializers.ModelSerializer):
    values = serializers.ListField(child=serializers.CharField(max_length=100), allow_empty=False)

    class Meta:
        model = ProductOption
        fields = ["name", "values", "display"]


class AttributeSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProductAttribute
        fields = ["key", "value"]
        validators = []


class AdminProductListSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source="category.__str__", read_only=True)
    image = serializers.SerializerMethodField()
    stock_status = serializers.CharField(read_only=True)
    status = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = [
            "id",
            "name",
            "slug",
            "sku",
            "category",
            "category_name",
            "price",
            "compare_at_price",
            "cost_price",
            "stock",
            "low_stock_threshold",
            "stock_status",
            "is_active",
            "is_archived",
            "is_featured",
            "is_bestseller",
            "status",
            "image",
            "updated_at",
        ]

    def get_image(self, p):
        first = next(iter(p.images.all()), None)
        return first.image_src(self.context.get("request")) if first else ""

    def get_status(self, p):
        return "archived" if p.is_archived else "published" if p.is_active else "draft"


class AdminProductSerializer(AdminProductListSerializer):
    slug = serializers.SlugField(required=False, allow_blank=True)
    sku = serializers.CharField(required=False, allow_blank=True, max_length=60)
    images = AdminImageSerializer(many=True, read_only=True)
    options = OptionSerializer(many=True, required=False)
    attributes = AttributeSerializer(many=True, required=False)
    initial_stock = serializers.IntegerField(write_only=True, required=False, min_value=0, default=0)

    class Meta(AdminProductListSerializer.Meta):
        fields = AdminProductListSerializer.Meta.fields + [
            "specs",
            "description",
            "video_url",
            "badge_label",
            "badge_tone",
            "popularity",
            "images",
            "options",
            "attributes",
            "initial_stock",
            "created_at",
        ]
        read_only_fields = ["stock", "created_at", "updated_at"]

    def validate_sku(self, value):
        value = value.strip().upper()
        if value and Product.objects.exclude(pk=getattr(self.instance, "pk", None)).filter(sku=value).exists():
            raise serializers.ValidationError("Another product already uses this SKU.")
        return value

    def validate_slug(self, value):
        if value and Product.objects.exclude(pk=getattr(self.instance, "pk", None)).filter(slug=value).exists():
            raise serializers.ValidationError("Another product already uses this URL slug.")
        return value

    def validate(self, attrs):
        price = attrs.get("price", getattr(self.instance, "price", None))
        compare = attrs.get("compare_at_price", getattr(self.instance, "compare_at_price", None))
        if compare is not None and price is not None and compare <= price:
            raise serializers.ValidationError({"compare_at_price": "The original price must be higher than the selling price."})
        names = [o["name"] for o in attrs.get("options", [])]
        if len(names) != len(set(names)):
            raise serializers.ValidationError({"options": "Each option needs a different name."})
        return attrs

    def _save_children(self, product, options, attributes):
        if options is not None:
            product.options.all().delete()
            ProductOption.objects.bulk_create(
                ProductOption(product=product, position=i, **o) for i, o in enumerate(options)
            )
        if attributes is not None:
            product.attributes.all().delete()
            seen = set()
            rows = []
            for a in attributes:
                pair = (a["key"].strip(), a["value"].strip())
                if all(pair) and pair not in seen:
                    seen.add(pair)
                    rows.append(ProductAttribute(product=product, key=pair[0], value=pair[1]))
            ProductAttribute.objects.bulk_create(rows)

    @transaction.atomic
    def create(self, data):
        from apps.products.inventory import adjust_stock

        options = data.pop("options", None)
        attributes = data.pop("attributes", None)
        initial_stock = data.pop("initial_stock", 0)
        data["slug"] = data.get("slug") or unique_slug(Product, data["name"])
        data["sku"] = data.get("sku") or generate_sku(data["category"])
        product = Product.objects.create(**data)
        self._save_children(product, options, attributes)
        if initial_stock:
            adjust_stock(product, initial_stock, StockMovement.Reason.ARRIVAL, actor=self.context["request"].user, note="Opening stock")
        return product

    @transaction.atomic
    def update(self, instance, data):
        options = data.pop("options", None)
        attributes = data.pop("attributes", None)
        data.pop("initial_stock", None)
        if "slug" in data and not data["slug"]:
            data["slug"] = unique_slug(Product, data.get("name", instance.name), exclude_pk=instance.pk)
        if "sku" in data and not data["sku"]:
            data.pop("sku")
        product = super().update(instance, data)
        self._save_children(product, options, attributes)
        return product


class BulkProductSerializer(serializers.Serializer):
    ACTIONS = ["publish", "unpublish", "archive", "unarchive", "feature", "unfeature", "bestseller", "unbestseller", "set_category", "delete"]
    ids = serializers.ListField(child=serializers.IntegerField(), allow_empty=False, max_length=500)
    action = serializers.ChoiceField(choices=ACTIONS)
    category = serializers.PrimaryKeyRelatedField(queryset=Category.objects.all(), required=False)

    def validate(self, attrs):
        if attrs["action"] == "set_category" and not attrs.get("category"):
            raise serializers.ValidationError({"category": "Choose a category."})
        return attrs


# ---------- Inventory ----------


class StockMovementSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source="product.name", read_only=True)
    product_sku = serializers.CharField(source="product.sku", read_only=True)
    reason_label = serializers.CharField(source="get_reason_display", read_only=True)
    actor_email = serializers.EmailField(source="actor.email", read_only=True, default=None)
    order_reference = serializers.CharField(source="order.reference", read_only=True, default=None)

    class Meta:
        model = StockMovement
        fields = [
            "id",
            "product",
            "product_name",
            "product_sku",
            "change",
            "stock_after",
            "reason",
            "reason_label",
            "note",
            "order_reference",
            "actor_email",
            "created_at",
        ]


class StockAdjustSerializer(serializers.Serializer):
    MANUAL_REASONS = [
        StockMovement.Reason.ARRIVAL,
        StockMovement.Reason.RETURN,
        StockMovement.Reason.DAMAGED,
        StockMovement.Reason.ADJUSTMENT,
    ]
    product = serializers.PrimaryKeyRelatedField(queryset=Product.objects.all())
    reason = serializers.ChoiceField(choices=[(r.value, r.label) for r in MANUAL_REASONS])
    quantity = serializers.IntegerField(min_value=0, help_text="Units to add or remove, or the new count for an adjustment.")
    note = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")

    def change(self) -> int:
        d = self.validated_data
        reason, qty, product = d["reason"], d["quantity"], d["product"]
        if reason == StockMovement.Reason.ADJUSTMENT:
            return qty - product.stock  # quantity is the counted stock
        if reason == StockMovement.Reason.DAMAGED:
            return -qty
        return qty


# ---------- Orders ----------


class AdminOrderListSerializer(serializers.ModelSerializer):
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    customer_name = serializers.CharField(source="full_name", read_only=True)
    item_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Order
        fields = [
            "reference",
            "status",
            "status_label",
            "fulfilment_method",
            "payment_method",
            "payment_status",
            "customer_name",
            "email",
            "phone",
            "total",
            "currency",
            "item_count",
            "created_at",
        ]


class AdminOrderDetailSerializer(AdminOrderListSerializer):
    items = serializers.SerializerMethodField()
    events = serializers.SerializerMethodField()
    allowed_next = serializers.SerializerMethodField()
    customer = serializers.SerializerMethodField()

    class Meta(AdminOrderListSerializer.Meta):
        fields = AdminOrderListSerializer.Meta.fields + [
            "first_name",
            "last_name",
            "street",
            "city",
            "postal_code",
            "subtotal",
            "discount",
            "promo_code",
            "shipping",
            "tax",
            "notes",
            "updated_at",
            "items",
            "events",
            "allowed_next",
            "customer",
            "payment_method_label",
            "payment_status_label",
            "paid_at",
            "amount_refunded",
            "payments",
            "delivery_zone_name",
            "rider",
            "rider_name",
            "tracking_number",
            "tracking_url",
            "delivered_at",
            "received_by",
            "failed_deliveries",
            "pickup_location_name",
            "pickup_code",
            "collected_at",
            "collected_by",
            "handed_over_by_email",
        ]
        read_only_fields = [f for f in fields if f != "notes"]

    payment_method_label = serializers.CharField(source="get_payment_method_display", read_only=True)
    payment_status_label = serializers.CharField(source="get_payment_status_display", read_only=True)
    rider_name = serializers.CharField(source="rider.__str__", read_only=True, default=None)
    handed_over_by_email = serializers.EmailField(source="handed_over_by.email", read_only=True, default=None)
    payments = serializers.SerializerMethodField()

    def get_payments(self, o):
        return [
            {
                "reference": p.reference,
                "kind": p.kind,
                "provider": p.get_provider_display(),
                "method": p.method,
                "channel": p.channel,
                "amount": p.amount,
                "status": p.status,
                "status_label": p.get_status_display(),
                "message": p.message,
                "recorded_by": p.recorded_by.email if p.recorded_by_id else None,
                "created_at": p.created_at,
            }
            for p in o.payments.all()
        ]

    def get_items(self, o):
        return [
            {
                "id": i.pk,
                "product": i.product_id,
                "name": i.product_name,
                "sku": i.sku,
                "image": i.image_url,
                "options": i.options,
                "unit_price": i.unit_price,
                "quantity": i.quantity,
                "line_total": i.line_total,
                "bundle": i.bundle.title if i.bundle_id else None,
            }
            for i in o.items.all()
        ]

    def get_events(self, o):
        labels = dict(Order.Status.choices)
        return [
            {
                "from_status": e.from_status,
                "to_status": e.to_status,
                "to_label": labels.get(e.to_status, e.to_status),
                "note": e.note,
                "actor": e.actor.email if e.actor_id else None,
                "created_at": e.created_at,
            }
            for e in o.events.all()
        ]

    def get_allowed_next(self, o):
        return [{"value": s, "label": Order.Status(s).label} for s in allowed_next(o)]

    def get_customer(self, o):
        if not o.user_id:
            return None
        return {"id": o.user_id, "email": o.user.email, "name": o.user.full_name}


class OrderStatusChangeSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=Order.Status.choices)
    note = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    restock = serializers.BooleanField(required=False, default=True, help_text="For returns: put the items back in stock.")
    pickup_code = serializers.CharField(max_length=6, required=False, allow_blank=True, default="")
    collected_by = serializers.CharField(max_length=80, required=False, allow_blank=True, default="")
    received_by = serializers.CharField(max_length=80, required=False, allow_blank=True, default="")


class DeliveryUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Order
        fields = ["rider", "tracking_number", "tracking_url"]


class RefundSerializer(serializers.Serializer):
    amount = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=0, required=False, allow_null=True)
    note = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")


class RecordPaymentSerializer(serializers.Serializer):
    method = serializers.ChoiceField(choices=[("cash", "Cash"), ("bank", "Bank transfer / other")], default="cash")
    note = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")


# ---------- Customers ----------


class AdminCustomerSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(read_only=True)
    order_count = serializers.IntegerField(read_only=True, default=0)
    total_spent = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True, default=0)
    last_order_at = serializers.DateTimeField(read_only=True, default=None)

    class Meta:
        model = User
        fields = [
            "id",
            "email",
            "first_name",
            "last_name",
            "full_name",
            "phone",
            "is_active",
            "marketing_opt_in",
            "date_joined",
            "last_login",
            "order_count",
            "total_spent",
            "last_order_at",
        ]
        read_only_fields = [f for f in fields if f != "is_active"]


# ---------- Staff ----------


def validate_modules(value):
    if value in (None, {}):
        return None
    if not isinstance(value, dict):
        raise serializers.ValidationError("Use a map of module to access level.")
    bad = [m for m, lvl in value.items() if m not in MODULES or lvl not in LEVELS]
    if bad:
        raise serializers.ValidationError(f"Unknown module or level: {', '.join(bad)}.")
    return value


class AdminStaffSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(read_only=True)
    role_label = serializers.CharField(source="get_role_display", read_only=True)
    access = serializers.SerializerMethodField()
    admin_modules = serializers.JSONField(required=False, allow_null=True, validators=[validate_modules])
    password = serializers.CharField(write_only=True, required=False, allow_blank=True, trim_whitespace=False)

    class Meta:
        model = User
        fields = [
            "id",
            "email",
            "first_name",
            "last_name",
            "full_name",
            "phone",
            "role",
            "role_label",
            "admin_modules",
            "access",
            "is_active",
            "is_superuser",
            "last_login",
            "date_joined",
            "password",
        ]
        read_only_fields = ["is_superuser", "last_login", "date_joined"]
        extra_kwargs = {"role": {"required": True, "allow_blank": False}}

    def get_access(self, user):
        return access_for(user) if user.is_active else {}

    def validate_email(self, value):
        value = value.strip().lower()
        if User.objects.exclude(pk=getattr(self.instance, "pk", None)).filter(email__iexact=value).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return value

    def validate_password(self, value):
        if value:
            from django.contrib.auth.password_validation import validate_password

            validate_password(value)
        return value

    def create(self, data):
        password = data.pop("password", "")
        user = User(username=data["email"], is_staff=True, **data)
        if password:
            user.set_password(password)
        else:
            user.set_unusable_password()
        user.save()
        return user

    def update(self, instance, data):
        data.pop("password", None)  # staff set their own passwords via the reset email
        if "email" in data:
            data["username"] = data["email"]
        return super().update(instance, data)


def role_catalog() -> dict:
    from apps.users.roles import ROLE_DESCRIPTIONS

    return {
        "modules": [{"key": k, "label": v} for k, v in MODULES.items()],
        "roles": [
            {
                "value": r.value,
                "label": r.label,
                "description": ROLE_DESCRIPTIONS[r],
                "access": ROLE_ACCESS[r],
                "staff_count": User.objects.filter(role=r.value, is_staff=True, is_active=True).count(),
            }
            for r in Role
        ],
    }


# ---------- Activity ----------


class ActivityLogSerializer(serializers.ModelSerializer):
    class Meta:
        model = ActivityLog
        fields = [
            "id",
            "actor",
            "actor_email",
            "action",
            "module",
            "object_type",
            "object_id",
            "object_repr",
            "description",
            "changes",
            "ip_address",
            "created_at",
        ]
