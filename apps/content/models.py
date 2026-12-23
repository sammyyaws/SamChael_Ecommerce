from django.db import models
from django.db.models import Q
from django.utils import timezone

from apps.products.models import ImageSourceMixin


class ScheduledQuerySet(models.QuerySet):
    def live(self):
        now = timezone.now()
        return self.filter(is_active=True).filter(Q(starts_at__isnull=True) | Q(starts_at__lte=now)).filter(Q(ends_at__isnull=True) | Q(ends_at__gte=now))


class Scheduled(models.Model):
    is_active = models.BooleanField(default=True)
    starts_at = models.DateTimeField(null=True, blank=True)
    ends_at = models.DateTimeField(null=True, blank=True)
    position = models.PositiveIntegerField(default=0)

    objects = ScheduledQuerySet.as_manager()

    class Meta:
        abstract = True
        ordering = ["position", "-id"]


class Announcement(Scheduled):
    """The thin bar at the top of every page."""

    message = models.CharField(max_length=160)
    link = models.CharField(max_length=200, blank=True)

    class Meta(Scheduled.Meta):
        pass

    def __str__(self):
        return self.message


class Banner(ImageSourceMixin, Scheduled):
    """The homepage hero, or a promotional banner/advert on the homepage."""

    class Placement(models.TextChoices):
        HERO = "hero", "Homepage hero"
        PROMO = "promo", "Homepage promo banner"

    placement = models.CharField(max_length=10, choices=Placement.choices, default=Placement.PROMO)
    eyebrow = models.CharField(max_length=80, blank=True)
    title = models.CharField(max_length=160)
    subtitle = models.TextField(blank=True)
    image_alt = models.CharField(max_length=160, blank=True)
    cta_label = models.CharField(max_length=40, blank=True)
    cta_link = models.CharField(max_length=200, blank=True)
    secondary_label = models.CharField(max_length=40, blank=True)
    secondary_link = models.CharField(max_length=200, blank=True)
    stats = models.JSONField(default=list, blank=True, help_text='Hero facts, e.g. [{"value": "18k Vermeil", "label": "Waterproof finish"}].')

    class Meta(Scheduled.Meta):
        pass

    def __str__(self):
        return f"{self.get_placement_display()}: {self.title}"

    def clean(self):
        # Banners may be text-only, unlike product images.
        pass


class Page(models.Model):
    """An editable page: About, Shipping, Returns, Sizing Guide, Privacy, Terms…"""

    slug = models.SlugField(unique=True)
    title = models.CharField(max_length=120)
    summary = models.CharField(max_length=255, blank=True, help_text="Shown under the title and in search results.")
    body = models.TextField(help_text="Markdown: ## for headings, - for lists, **bold**, [link](https://…).")
    is_published = models.BooleanField(default=True)
    show_in_footer = models.BooleanField(default=True)
    position = models.PositiveIntegerField(default=0)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["position", "title"]

    def __str__(self):
        return self.title


class FAQ(models.Model):
    question = models.CharField(max_length=255)
    answer = models.TextField(help_text="Markdown allowed.")
    category = models.CharField(max_length=60, blank=True, help_text="e.g. Orders, Delivery, Wigs, Jewelry.")
    is_published = models.BooleanField(default=True)
    position = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["category", "position", "id"]
        verbose_name = "FAQ"

    def __str__(self):
        return self.question
