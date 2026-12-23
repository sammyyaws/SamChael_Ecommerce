from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models


class Vertical(models.TextChoices):
    """Top-level shop sections. Each category belongs to one."""

    WIGS = "wigs", "Wigs"
    JEWELRY = "jewelry", "Jewelry & Watches"
    BAGS = "bags", "Bags"


class ImageSourceMixin(models.Model):
    """An uploaded image, or an external URL (handy for CDN images and seed data)."""

    image = models.ImageField(upload_to="uploads/%Y/%m/", blank=True)
    image_url = models.URLField(max_length=1000, blank=True, help_text="Used when no file is uploaded.")

    class Meta:
        abstract = True

    def clean(self):
        super().clean()
        if not self.image and not self.image_url:
            raise ValidationError("Upload an image or give an image URL.")

    def image_src(self, request=None) -> str:
        if self.image:
            url = self.image.url
            return request.build_absolute_uri(url) if request else url
        return self.image_url


class Category(ImageSourceMixin):
    """Top-level category (e.g. Earrings) or, with a parent, a subcategory (e.g. Earrings › Hoops)."""

    name = models.CharField(max_length=80)
    slug = models.SlugField(unique=True)
    parent = models.ForeignKey(
        "self", on_delete=models.PROTECT, null=True, blank=True, related_name="children", help_text="Set to make this a subcategory."
    )
    tagline = models.CharField(max_length=120, blank=True)
    vertical = models.CharField(max_length=20, choices=Vertical.choices)
    position = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["position", "name"]
        verbose_name_plural = "categories"

    def __str__(self):
        return f"{self.parent} › {self.name}" if self.parent_id else self.name

    def clean(self):
        # Categories without an image are allowed (subcategories often don't have one).
        if self.parent_id:
            if self.parent_id == self.pk:
                raise ValidationError({"parent": "A category can't be its own parent."})
            if self.parent.parent_id:
                raise ValidationError({"parent": "Subcategories can only be one level deep."})
            self.vertical = self.parent.vertical


class ProductQuerySet(models.QuerySet):
    def active(self):
        """What shoppers can see: published, not archived, in a visible category."""
        return self.filter(is_active=True, is_archived=False, category__is_active=True)


class Product(models.Model):
    class BadgeTone(models.TextChoices):
        NEUTRAL = "neutral", "Neutral"
        SECONDARY = "secondary", "Gold"
        SUCCESS = "success", "Green"

    category = models.ForeignKey(Category, on_delete=models.PROTECT, related_name="products")
    name = models.CharField(max_length=160)
    slug = models.SlugField(max_length=180, unique=True)
    sku = models.CharField("SKU", max_length=60, unique=True)
    specs = models.CharField(max_length=200, blank=True, help_text='Short line on cards, e.g. "13x6 HD Lace · 180% Density".')
    description = models.TextField(blank=True)
    price = models.DecimalField(max_digits=10, decimal_places=2, validators=[MinValueValidator(0)])
    compare_at_price = models.DecimalField(
        max_digits=10, decimal_places=2, null=True, blank=True, help_text="Original price, shown struck through."
    )
    cost_price = models.DecimalField(
        max_digits=10, decimal_places=2, null=True, blank=True, help_text="What you paid per unit. Used for inventory value."
    )
    stock = models.PositiveIntegerField(default=0, help_text="Change stock from Inventory so every change is recorded.")
    low_stock_threshold = models.PositiveIntegerField(default=5, help_text="Warn when stock falls to this level.")
    video_url = models.URLField(blank=True)
    badge_label = models.CharField(max_length=40, blank=True, help_text='e.g. "Bestseller" or "New Drop".')
    badge_tone = models.CharField(max_length=20, choices=BadgeTone.choices, default=BadgeTone.NEUTRAL)
    popularity = models.IntegerField(default=0, help_text="Higher shows first when sorting by popularity.")
    is_featured = models.BooleanField(default=False)
    is_bestseller = models.BooleanField(default=False)
    is_active = models.BooleanField("published", default=True)
    is_archived = models.BooleanField(default=False, help_text="Archived products are hidden everywhere except the archive.")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = ProductQuerySet.as_manager()

    class Meta:
        ordering = ["-popularity", "-created_at"]
        indexes = [models.Index(fields=["is_active", "-popularity"])]

    def __str__(self):
        return self.name

    @property
    def vertical(self) -> str:
        return self.category.vertical

    @property
    def in_stock(self) -> bool:
        return self.stock > 0

    @property
    def stock_status(self) -> str:
        if self.stock == 0:
            return "out"
        return "low" if self.stock <= self.low_stock_threshold else "ok"

    def clean(self):
        if self.compare_at_price is not None and self.compare_at_price <= self.price:
            raise ValidationError({"compare_at_price": "Must be higher than the price."})


class ProductImage(ImageSourceMixin):
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="images")
    alt = models.CharField(max_length=160, blank=True)
    position = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["position", "id"]

    def __str__(self):
        return f"{self.product} image {self.position}"


class ProductOption(models.Model):
    """A choice the shopper makes, such as Length or Cap Size."""

    class Display(models.TextChoices):
        PILLS = "pills", "Pills"
        SELECT = "select", "Dropdown"

    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="options")
    name = models.CharField(max_length=60)
    values = models.JSONField(default=list, help_text='A list, e.g. ["16\\"", "18\\""].')
    display = models.CharField(max_length=10, choices=Display.choices, default=Display.PILLS)
    position = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["position", "id"]
        constraints = [models.UniqueConstraint(fields=["product", "name"], name="unique_option_name_per_product")]

    def __str__(self):
        return f"{self.product}: {self.name}"

    def clean(self):
        if not isinstance(self.values, list) or not self.values or not all(isinstance(v, str) and v for v in self.values):
            raise ValidationError({"values": "Give a non-empty list of text values."})


class ProductAttribute(models.Model):
    """A filterable fact about a product, e.g. key="texture", value="body-wave". Repeat a key for several values."""

    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="attributes")
    key = models.CharField(max_length=50)
    value = models.CharField(max_length=100)

    class Meta:
        ordering = ["key", "value"]
        constraints = [models.UniqueConstraint(fields=["product", "key", "value"], name="unique_product_attribute")]
        indexes = [models.Index(fields=["key", "value"])]

    def __str__(self):
        return f"{self.key}={self.value}"


class FilterGroup(models.Model):
    """A filter shown in a vertical's sidebar. `key` matches ProductAttribute.key."""

    class Type(models.TextChoices):
        CHECKBOX = "checkbox", "Checkboxes"
        PILL = "pill", "Pills"
        SELECT = "select", "Dropdown"

    vertical = models.CharField(max_length=20, choices=Vertical.choices)
    key = models.CharField(max_length=50)
    label = models.CharField(max_length=80)
    type = models.CharField(max_length=10, choices=Type.choices, default=Type.CHECKBOX)
    position = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["vertical", "position", "id"]
        constraints = [models.UniqueConstraint(fields=["vertical", "key"], name="unique_filter_per_vertical")]

    def __str__(self):
        return f"{self.get_vertical_display()}: {self.label}"


class FilterOption(models.Model):
    group = models.ForeignKey(FilterGroup, on_delete=models.CASCADE, related_name="options")
    value = models.CharField(max_length=100)
    label = models.CharField(max_length=100)
    position = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["position", "id"]
        constraints = [models.UniqueConstraint(fields=["group", "value"], name="unique_filter_option")]

    def __str__(self):
        return self.label


class Bundle(models.Model):
    """A "Shop the Look" set. Buying every piece together earns the discount."""

    title = models.CharField(max_length=120)
    eyebrow = models.CharField(max_length=80, blank=True, help_text='Small heading, e.g. "Curated Bundle · Save 15%".')
    description = models.TextField(blank=True)
    discount_percent = models.PositiveSmallIntegerField(validators=[MinValueValidator(1), MaxValueValidator(90)])
    products = models.ManyToManyField(Product, through="BundleItem", related_name="bundles")
    position = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["position", "id"]

    def __str__(self):
        return self.title


class BundleItem(models.Model):
    bundle = models.ForeignKey(Bundle, on_delete=models.CASCADE, related_name="items")
    product = models.ForeignKey(Product, on_delete=models.CASCADE)
    position = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["position", "id"]
        constraints = [models.UniqueConstraint(fields=["bundle", "product"], name="unique_bundle_product")]


class Review(models.Model):
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="reviews")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="reviews")
    author_name = models.CharField(max_length=80)
    location = models.CharField(max_length=80, blank=True)
    variant = models.CharField(max_length=80, blank=True, help_text='What they bought, e.g. 22" HD Lace.')
    rating = models.PositiveSmallIntegerField(validators=[MinValueValidator(1), MaxValueValidator(5)])
    body = models.TextField()
    image = models.ImageField(upload_to="reviews/%Y/%m/", blank=True)
    image_url = models.URLField(max_length=1000, blank=True)
    is_approved = models.BooleanField(default=False, help_text="Only approved reviews are shown in the store.")
    is_verified_purchase = models.BooleanField(default=False, help_text="The reviewer bought this product from us.")
    moderation_note = models.CharField(max_length=255, blank=True, help_text="Why it was hidden (internal).")
    reply = models.TextField(blank=True, help_text="The store's public reply.")
    replied_at = models.DateTimeField(null=True, blank=True)
    replied_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.author_name} on {self.product} ({self.rating}/5)"

    def image_src(self, request=None) -> str:
        if self.image:
            return request.build_absolute_uri(self.image.url) if request else self.image.url
        return self.image_url


class StockMovement(models.Model):
    """Every change to a product's stock, so stock levels can always be explained."""

    class Reason(models.TextChoices):
        ARRIVAL = "arrival", "New stock arrival"
        SALE = "sale", "Sold"
        RELEASE = "release", "Released (order cancelled)"
        RETURN = "return", "Customer return"
        DAMAGED = "damaged", "Damaged / written off"
        ADJUSTMENT = "adjustment", "Stock count adjustment"

    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="stock_movements")
    change = models.IntegerField(help_text="Positive adds stock, negative removes it.")
    stock_after = models.PositiveIntegerField()
    reason = models.CharField(max_length=20, choices=Reason.choices)
    note = models.CharField(max_length=255, blank=True)
    order = models.ForeignKey("orders.Order", on_delete=models.SET_NULL, null=True, blank=True, related_name="stock_movements")
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [models.Index(fields=["product", "-created_at"])]

    def __str__(self):
        return f"{self.product}: {self.change:+d} ({self.get_reason_display()})"
