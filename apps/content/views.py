from rest_framework import permissions
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import FAQ, Announcement, Banner, Page


def banner_payload(b: Banner, request) -> dict:
    return {
        "id": b.pk,
        "eyebrow": b.eyebrow,
        "title": b.title,
        "description": b.subtitle,
        "image": b.image_src(request) or None,
        "imageAlt": b.image_alt or b.title,
        "primaryCta": {"label": b.cta_label, "href": b.cta_link} if b.cta_label and b.cta_link else None,
        "secondaryCta": {"label": b.secondary_label, "href": b.secondary_link} if b.secondary_label and b.secondary_link else None,
        "stats": [s for s in (b.stats or []) if isinstance(s, dict) and s.get("value")],
    }


class HomeContentView(APIView):
    """GET /api/content/home/ → announcement, hero and promo banners."""

    permission_classes = [permissions.AllowAny]

    def get(self, request):
        hero = Banner.objects.live().filter(placement=Banner.Placement.HERO).first()
        return Response(
            {
                "announcements": [{"message": a.message, "link": a.link} for a in Announcement.objects.live()[:3]],
                "hero": banner_payload(hero, request) if hero else None,
                "promos": [banner_payload(b, request) for b in Banner.objects.live().filter(placement=Banner.Placement.PROMO)[:4]],
            }
        )


class PageListView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        return Response([{"slug": p.slug, "title": p.title, "showInFooter": p.show_in_footer} for p in Page.objects.filter(is_published=True)])


class PageDetailView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request, slug):
        page = Page.objects.filter(slug=slug, is_published=True).first()
        if page is None:
            return Response({"detail": "Page not found."}, status=404)
        return Response({"slug": page.slug, "title": page.title, "summary": page.summary, "body": page.body, "updatedAt": page.updated_at.isoformat()})


class FAQListView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        return Response([{"id": f.pk, "question": f.question, "answer": f.answer, "category": f.category} for f in FAQ.objects.filter(is_published=True)])
