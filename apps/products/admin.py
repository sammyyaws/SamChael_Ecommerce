from django.contrib import admin
from django.utils.html import format_html

from .models import (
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


def thumb(src: str, size: int = 48):
    return format_html('<img src="{}" style="width:{}px;height:{}px;object-fit:cover;border-radius:2px">', src, size, size) if src else "—"


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    list_display = ["preview", "name", "vertical", "position", "is_active"]
    list_editable = ["position", "is_active"]
    list_filter = ["vertical", "is_active"]
    prepopulated_fields = {"slug": ["name"]}

    @admin.display(description="")
    def preview(self, obj):
        return thumb(obj.image_src())


class ProductImageInline(admin.TabularInline):
    model = ProductImage
    extra = 1
    fields = ["preview", "image", "image_url", "alt", "position"]
    readonly_fields = ["preview"]

    @admin.display(description="")
    def preview(self, obj):
        return thumb(obj.image_src()) if obj.pk else "—"


class ProductOptionInline(admin.TabularInline):
    model = ProductOption
    extra = 0


class ProductAttributeInline(admin.TabularInline):
    model = ProductAttribute
    extra = 1
    verbose_name = "filter attribute"
    verbose_name_plural = "filter attributes (key must match a filter group key, e.g. texture=body-wave)"


@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    list_display = ["preview", "name", "category", "price", "stock", "popularity", "is_active"]
    list_editable = ["price", "stock", "is_active"]
    list_filter = ["category__vertical", "category", "is_active"]
    search_fields = ["name", "sku", "slug"]
    prepopulated_fields = {"slug": ["name"]}
    list_select_related = ["category"]
    inlines = [ProductImageInline, ProductOptionInline, ProductAttributeInline]
    fieldsets = [
        (None, {"fields": ["name", "slug", "sku", "category", "is_active"]}),
        ("Pricing & stock", {"fields": ["price", "compare_at_price", "stock"]}),
        ("Content", {"fields": ["specs", "description", "video_url"]}),
        ("Merchandising", {"fields": ["badge_label", "badge_tone", "popularity"]}),
    ]

    def get_queryset(self, request):
        return super().get_queryset(request).prefetch_related("images")

    @admin.display(description="")
    def preview(self, obj):
        first = obj.images.all()[:1]
        return thumb(first[0].image_src()) if first else "—"


class FilterOptionInline(admin.TabularInline):
    model = FilterOption
    extra = 1


@admin.register(FilterGroup)
class FilterGroupAdmin(admin.ModelAdmin):
    list_display = ["label", "key", "vertical", "type", "position"]
    list_editable = ["position"]
    list_filter = ["vertical"]
    inlines = [FilterOptionInline]


class BundleItemInline(admin.TabularInline):
    model = BundleItem
    extra = 1
    autocomplete_fields = ["product"]


@admin.register(Bundle)
class BundleAdmin(admin.ModelAdmin):
    list_display = ["title", "discount_percent", "position", "is_active"]
    list_editable = ["position", "is_active"]
    inlines = [BundleItemInline]


@admin.register(Review)
class ReviewAdmin(admin.ModelAdmin):
    list_display = ["product", "author_name", "rating", "is_approved", "created_at"]
    list_filter = ["is_approved", "rating"]
    search_fields = ["author_name", "body", "product__name"]
    autocomplete_fields = ["product", "user"]
    actions = ["approve", "unapprove"]

    @admin.action(description="Approve selected reviews")
    def approve(self, request, queryset):
        queryset.update(is_approved=True)

    @admin.action(description="Hide selected reviews")
    def unapprove(self, request, queryset):
        queryset.update(is_approved=False)
