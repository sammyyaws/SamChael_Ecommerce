import io

from django.core import mail
from django.core.management import call_command
from django.test import override_settings
from rest_framework.test import APIClient

from apps.content.models import Banner, Page
from apps.orders.models import Order, PromoCode
from apps.products.models import Product, Review
from apps.support.models import Ticket

from .tests import STORE, AdminTestCase


@override_settings(STORE=STORE)
class ContentTests(AdminTestCase):
    def setUp(self):
        super().setUp()
        call_command("seed_content", verbosity=0)

    def test_public_home_pages_and_faqs(self):
        home = APIClient().get("/api/content/home/").json()
        self.assertEqual(home["hero"]["primaryCta"]["href"], "/collections/wigs")
        self.assertEqual(len(home["announcements"]), 1)
        page = APIClient().get("/api/content/pages/returns/").json()
        self.assertIn("uncut", page["body"])
        self.assertEqual(APIClient().get("/api/content/pages/nope/").status_code, 404)
        self.assertGreaterEqual(len(APIClient().get("/api/content/faqs/").json()), 6)

    def test_admin_edits_content_and_unpublishes(self):
        c = self.as_("store_manager")
        page = Page.objects.get(slug="about")
        c.patch(f"/api/admin/pages/{page.pk}/", {"is_published": False}, format="json")
        self.assertEqual(APIClient().get("/api/content/pages/about/").status_code, 404)
        res = c.post("/api/admin/pages/", {"title": "Care Guide", "body": "## Washing"}, format="json")
        self.assertEqual(res.json()["slug"], "care-guide")
        hero = Banner.objects.get(placement="hero")
        bad = c.patch(f"/api/admin/banners/{hero.pk}/", {"stats": [{"oops": 1}]}, format="json")
        self.assertEqual(bad.status_code, 400)
        self.assertEqual(self.as_("order_manager").post("/api/admin/faqs/", {"question": "Q", "answer": "A"}, format="json").status_code, 403)


@override_settings(STORE=STORE)
class SupportTests(AdminTestCase):
    def test_contact_form_creates_ticket_and_staff_can_reply(self):
        with self.captureOnCommitCallbacks(execute=True):
            res = APIClient().post(
                "/api/support/",
                {"name": "Akua Owusu", "email": "akua@example.com", "category": "delivery", "subject": "Where is my wig?", "message": "Ordered last week."},
                format="json",
            )
        self.assertEqual(res.status_code, 201, res.content)
        ref = res.json()["reference"]
        self.assertIn(ref, mail.outbox[-1].subject)
        c = self.as_("order_manager")
        listed = c.get("/api/admin/support/?open=true").json()
        self.assertEqual(listed["results"][0]["reference"], ref)
        c.post(f"/api/admin/support/{ref}/reply/", {"body": "Internal: check rider", "internal": True}, format="json")
        sent_before = len(mail.outbox)
        detail = c.post(f"/api/admin/support/{ref}/reply/", {"body": "It's out for delivery today."}, format="json").json()
        self.assertEqual(len(mail.outbox), sent_before + 1)  # internal note wasn't emailed
        self.assertEqual(detail["status"], "in_progress")
        self.assertEqual(len(detail["messages"]), 3)
        self.assertEqual(detail["assigned_to"], self.users["order_manager"].pk)
        c.patch(f"/api/admin/support/{ref}/", {"status": "resolved"}, format="json")
        self.assertEqual(Ticket.objects.get(reference=ref).status, "resolved")
        self.assertEqual(self.as_("inventory_manager").get("/api/admin/support/").status_code, 403)


@override_settings(STORE=STORE)
class ReviewTests(AdminTestCase):
    def test_review_verified_moderation_reply_and_stats(self):
        hoops = Product.objects.get(slug="celeste-sculpted-hoops")
        order = self.place_order(user=self.customer)
        Order.objects.filter(pk=order.pk).update(status="delivered")
        shopper = APIClient()
        shopper.force_authenticate(self.customer)
        res = shopper.post("/api/reviews/", {"product": hoops.slug, "rating": 5, "body": "Gorgeous and light."}, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        dup = shopper.post("/api/reviews/", {"product": hoops.slug, "rating": 4, "body": "Again"}, format="json")
        self.assertEqual(dup.status_code, 400)
        review = Review.objects.get(body="Gorgeous and light.")
        self.assertTrue(review.is_verified_purchase)

        c = self.as_("store_manager")
        pending = c.get("/api/admin/reviews/?status=pending").json()["results"]
        self.assertIn(review.pk, [r["id"] for r in pending])
        c.patch(f"/api/admin/reviews/{review.pk}/", {"is_approved": True}, format="json")
        c.post(f"/api/admin/reviews/{review.pk}/reply/", {"reply": "Thank you, Efua!"}, format="json")
        public = APIClient().get(f"/api/reviews/?product={hoops.slug}").json()
        mine = next(r for r in public if r["body"] == "Gorgeous and light.")
        self.assertEqual((mine["verified"], mine["reply"]), (True, "Thank you, Efua!"))
        summary = APIClient().get(f"/api/reviews/summary/?product={hoops.slug}").json()
        self.assertEqual(summary["distribution"]["5"], 1)
        c.patch(f"/api/admin/reviews/{review.pk}/", {"is_approved": False, "moderation_note": "Spam"}, format="json")
        self.assertEqual(c.get("/api/admin/reviews/?status=hidden").json()["count"], 1)


@override_settings(STORE=STORE)
class PromotionAndReportTests(AdminTestCase):
    def test_create_codes_and_campaign(self):
        c = self.as_("store_manager")
        camp = c.post("/api/admin/campaigns/", {"name": "Christmas"}, format="json").json()
        res = c.post(
            "/api/admin/promo-codes/",
            {"code": "xmas-25", "discount_type": "fixed", "amount_off": "25.00", "campaign": camp["id"], "categories": [Product.objects.get(slug="solis-espresso-tote").category_id]},
            format="json",
        )
        self.assertEqual(res.status_code, 201, res.content)
        self.assertEqual(res.json()["code"], "XMAS-25")
        self.assertEqual(c.post("/api/admin/promo-codes/", {"code": "BAD", "discount_type": "percent"}, format="json").status_code, 400)
        self.assertEqual(c.post("/api/admin/promo-codes/", {"code": "xmas-25", "percent_off": 5}, format="json").status_code, 400)
        self.assertTrue(PromoCode.objects.filter(code="XMAS-25", campaign_id=camp["id"]).exists())

    def test_reports_json_and_exports(self):
        self.place_order(quantity=2)
        c = self.as_("finance_manager")
        sales = c.get("/api/admin/reports/sales/").json()
        self.assertEqual(sales["columns"][0], "Period")
        self.assertEqual(sales["totals"][1], 1)
        products = c.get("/api/admin/reports/products/").json()
        self.assertEqual(products["rows"][0][0], "Celeste Sculpted Hoops")
        self.assertEqual(products["rows"][-1][3], 0)  # least sellers include zero sales
        for fmt, magic in [("csv", b"Period"), ("xlsx", b"PK"), ("pdf", b"%PDF")]:
            res = c.get(f"/api/admin/reports/sales/?export={fmt}")
            self.assertEqual(res.status_code, 200)
            self.assertTrue(res.content.startswith(magic), fmt)
            self.assertIn("attachment", res["Content-Disposition"])
        from openpyxl import load_workbook

        wb = load_workbook(io.BytesIO(c.get("/api/admin/reports/inventory/?export=xlsx").content))
        self.assertEqual(wb.active["A1"].value, "Product")
        self.assertEqual(self.as_("order_manager").get("/api/admin/reports/sales/").status_code, 403)
