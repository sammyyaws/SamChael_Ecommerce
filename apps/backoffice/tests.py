import io
import re
import tempfile
from decimal import Decimal

from django.core import mail
from django.core.cache import cache
from django.core.management import call_command
from django.test import TestCase, override_settings
from PIL import Image
from rest_framework.test import APIClient

from apps.orders.models import Order
from apps.products.models import Category, Product, StockMovement
from apps.users.models import User
from apps.users.roles import Role

from .models import ActivityLog

STORE = {"CURRENCY": "USD", "FREE_SHIPPING_THRESHOLD": "200", "FLAT_SHIPPING": "15", "TAX_RATE": "0.08"}


def png_file(name="photo.png"):
    buf = io.BytesIO()
    Image.new("RGB", (4, 4), "white").save(buf, "PNG")
    buf.seek(0)
    buf.name = name
    return buf


@override_settings(STORE=STORE, MEDIA_ROOT=tempfile.mkdtemp(prefix="samchael-test-media-"))
class AdminTestCase(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_catalog", no_delivery=True, verbosity=0)
        cls.users = {}
        for role in Role:
            cls.users[role.value] = User.objects.create_user(
                username=f"{role.value}@x.com", email=f"{role.value}@x.com", password="Staff2026pass", is_staff=True, role=role.value
            )
        cls.customer = User.objects.create_user(username="c@x.com", email="c@x.com", password="Shopper2026", first_name="Efua")

    def setUp(self):
        cache.clear()
        self.client = APIClient()

    def as_(self, who):
        self.client.force_authenticate(self.users[who] if isinstance(who, str) else who)
        return self.client

    def place_order(self, product_slug="celeste-sculpted-hoops", quantity=1, user=None):
        product = Product.objects.get(slug=product_slug)
        client = APIClient()
        if user:
            client.force_authenticate(user)
        res = client.post(
            "/api/orders/",
            {
                "email": "c@x.com",
                "phone": "+233200000000",
                "first_name": "Efua",
                "last_name": "Boateng",
                "street": "2 Ring Rd",
                "city": "Accra",
                "postal_code": "00233",
                "payment_method": "cash_delivery",
                "items": [{"product_id": product.pk, "quantity": quantity}],
            },
            format="json",
        )
        self.assertEqual(res.status_code, 201, res.content)
        return Order.objects.get(reference=res.json()["reference"])


class AccessTests(AdminTestCase):
    def test_customers_and_anonymous_are_kept_out(self):
        self.assertIn(self.client.get("/api/admin/me/").status_code, (401, 403))
        self.client.force_authenticate(self.customer)
        self.assertEqual(self.client.get("/api/admin/me/").status_code, 403)
        self.assertEqual(self.client.get("/api/admin/products/").status_code, 403)

    def test_me_lists_modules_for_role(self):
        data = self.as_("inventory_manager").get("/api/admin/me/").json()
        self.assertEqual(data["role"], "inventory_manager")
        self.assertEqual(data["access"]["inventory"], "manage")
        self.assertEqual(data["access"]["products"], "view")
        self.assertNotIn("orders", data["access"])

    def test_view_vs_manage(self):
        c = self.as_("order_manager")
        self.assertEqual(c.get("/api/admin/products/").status_code, 200)
        self.assertEqual(c.post("/api/admin/products/", {"name": "X"}, format="json").status_code, 403)
        self.assertEqual(c.get("/api/admin/inventory/summary/").status_code, 403)

        order = self.place_order()
        finance = self.as_("finance_manager")
        self.assertEqual(finance.get(f"/api/admin/orders/{order.reference}/").status_code, 200)
        self.assertEqual(finance.post(f"/api/admin/orders/{order.reference}/status/", {"status": "confirmed"}, format="json").status_code, 403)
        self.assertEqual(self.as_("store_manager").get("/api/admin/staff/").status_code, 403)

    def test_custom_module_override(self):
        u = self.users["order_manager"]
        u.admin_modules = {"orders": "view", "inventory": "manage"}
        u.save()
        c = self.as_(u)
        self.assertEqual(c.get("/api/admin/inventory/summary/").status_code, 200)
        order = self.place_order()
        self.assertEqual(c.post(f"/api/admin/orders/{order.reference}/status/", {"status": "confirmed"}, format="json").status_code, 403)

    def test_deactivated_staff_lose_access(self):
        u = self.users["store_manager"]
        u.is_active = False
        u.save()
        self.client.force_authenticate(u)
        self.assertEqual(self.client.get("/api/admin/products/").status_code, 403)


class ProductAdminTests(AdminTestCase):
    def test_create_with_options_attributes_and_opening_stock(self):
        cat = Category.objects.get(slug="earrings")
        res = self.as_("store_manager").post(
            "/api/admin/products/",
            {
                "name": "Aurora Drop Earrings",
                "category": cat.pk,
                "price": "95.00",
                "cost_price": "40.00",
                "initial_stock": 12,
                "is_featured": True,
                "options": [{"name": "Finish", "values": ["Gold", "Silver"], "display": "pills"}],
                "attributes": [{"key": "material", "value": "vermeil"}],
            },
            format="json",
        )
        self.assertEqual(res.status_code, 201, res.content)
        data = res.json()
        self.assertTrue(data["sku"].startswith("SC-JW-"))
        self.assertEqual(data["slug"], "aurora-drop-earrings")
        self.assertEqual(data["stock"], 12)
        self.assertEqual(StockMovement.objects.get(product_id=data["id"]).reason, "arrival")
        self.assertTrue(ActivityLog.objects.filter(module="products", action="create").exists())
        public = APIClient().get("/api/products/aurora-drop-earrings/").json()
        self.assertEqual(public["options"][0]["values"], ["Gold", "Silver"])

    def test_validation(self):
        cat = Category.objects.get(slug="earrings")
        c = self.as_("store_manager")
        res = c.post("/api/admin/products/", {"name": "A", "category": cat.pk, "price": "50", "compare_at_price": "40"}, format="json")
        self.assertEqual(res.status_code, 400)
        res = c.post("/api/admin/products/", {"name": "A", "category": cat.pk, "price": "50", "sku": "SC-WG-22HD"}, format="json")
        self.assertIn("sku", res.json())

    def test_stock_cannot_be_edited_directly(self):
        p = Product.objects.get(slug="solis-espresso-tote")
        before = p.stock
        self.as_("store_manager").patch(f"/api/admin/products/{p.pk}/", {"stock": 999, "price": "300.00"}, format="json")
        p.refresh_from_db()
        self.assertEqual(p.stock, before)
        self.assertEqual(p.price, Decimal("300.00"))

    def test_filters_and_bulk_archive(self):
        c = self.as_("store_manager")
        Product.objects.filter(slug="solis-espresso-tote").update(stock=2, low_stock_threshold=5)
        low = c.get("/api/admin/products/?stock=low").json()["results"]
        self.assertEqual([p["sku"] for p in low], [Product.objects.get(slug="solis-espresso-tote").sku])
        ids = list(Product.objects.filter(category__slug="bags").values_list("pk", flat=True))
        res = c.post("/api/admin/products/bulk/", {"ids": ids, "action": "archive"}, format="json")
        self.assertEqual(res.json()["updated"], 2)
        self.assertEqual(APIClient().get("/api/products/?vertical=bags").json()["count"], 0)
        self.assertEqual(c.get("/api/admin/products/?status=archived").json()["count"], 2)
        self.assertEqual(c.get("/api/admin/products/").json()["count"], 6)

    def test_image_upload_and_delete(self):
        p = Product.objects.get(slug="solis-espresso-tote")
        c = self.as_("store_manager")
        res = c.post(f"/api/admin/products/{p.pk}/images/", {"images": [png_file("a.png"), png_file("b.png")]}, format="multipart")
        self.assertEqual(res.status_code, 201, res.content)
        self.assertEqual(len(res.json()), 3)
        new_id = res.json()[-1]["id"]
        self.assertTrue(res.json()[-1]["src"].startswith("http://testserver/media/"))
        self.assertEqual(c.delete(f"/api/admin/products/{p.pk}/images/{new_id}/").status_code, 204)


class CategoryAdminTests(AdminTestCase):
    def test_subcategory_inherits_section_and_rolls_up(self):
        earrings = Category.objects.get(slug="earrings")
        c = self.as_("store_manager")
        res = c.post("/api/admin/categories/", {"name": "Hoops", "parent": earrings.pk}, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        hoops = Category.objects.get(pk=res.json()["id"])
        self.assertEqual(hoops.vertical, "jewelry")
        Product.objects.filter(slug="celeste-sculpted-hoops").update(category=hoops)
        slugs = [p["slug"] for p in APIClient().get("/api/products/?category=earrings").json()["results"]]
        self.assertIn("celeste-sculpted-hoops", slugs)
        nested = c.post("/api/admin/categories/", {"name": "Tiny", "parent": hoops.pk}, format="json")
        self.assertEqual(nested.status_code, 400)

    def test_cannot_delete_category_with_products(self):
        cat = Category.objects.get(slug="bags")
        res = self.as_("store_manager").delete(f"/api/admin/categories/{cat.pk}/")
        self.assertEqual(res.status_code, 400)
        self.assertIn("still has products", res.json()["detail"])


class OrderAdminTests(AdminTestCase):
    def test_full_delivery_flow_with_history(self):
        order = self.place_order()
        c = self.as_("order_manager")
        for step in ["confirmed", "processing", "ready", "shipped", "delivered"]:
            res = c.post(f"/api/admin/orders/{order.reference}/status/", {"status": step}, format="json")
            self.assertEqual(res.status_code, 200, res.content)
        data = res.json()
        self.assertEqual(data["status"], "delivered")
        self.assertEqual([e["to_status"] for e in data["events"]], ["pending", "confirmed", "processing", "ready", "shipped", "delivered"])
        self.assertEqual([a["value"] for a in data["allowed_next"]], ["returned"])

    def test_invalid_transitions(self):
        order = self.place_order()
        c = self.as_("order_manager")
        self.assertEqual(c.post(f"/api/admin/orders/{order.reference}/status/", {"status": "delivered"}, format="json").status_code, 400)
        # Delivery orders can't go to pickup statuses; unpaid orders can't be refunded.
        for step in ["confirmed", "processing", "ready"]:
            c.post(f"/api/admin/orders/{order.reference}/status/", {"status": step}, format="json")
        self.assertEqual(c.post(f"/api/admin/orders/{order.reference}/status/", {"status": "ready_for_pickup"}, format="json").status_code, 400)
        c.post(f"/api/admin/orders/{order.reference}/status/", {"status": "cancelled"}, format="json")
        self.assertEqual(c.post(f"/api/admin/orders/{order.reference}/status/", {"status": "refunded"}, format="json").status_code, 400)

    def test_cancel_releases_stock_and_return_can_skip_restock(self):
        hoops = Product.objects.get(slug="celeste-sculpted-hoops")
        start = hoops.stock
        order = self.place_order(quantity=2)
        hoops.refresh_from_db()
        self.assertEqual(hoops.stock, start - 2)
        self.as_("order_manager").post(f"/api/admin/orders/{order.reference}/status/", {"status": "cancelled", "note": "Customer asked"}, format="json")
        hoops.refresh_from_db()
        self.assertEqual(hoops.stock, start)
        self.assertEqual(StockMovement.objects.filter(order=order, reason="release").count(), 1)

        order2 = self.place_order()
        c = self.as_("order_manager")
        for step in ["confirmed", "processing", "ready", "shipped", "delivered"]:
            c.post(f"/api/admin/orders/{order2.reference}/status/", {"status": step}, format="json")
        c.post(f"/api/admin/orders/{order2.reference}/status/", {"status": "returned", "restock": False}, format="json")
        hoops.refresh_from_db()
        self.assertEqual(hoops.stock, start - 1)

    def test_list_filters_and_notes(self):
        o1 = self.place_order()
        self.place_order(product_slug="solis-espresso-tote")
        c = self.as_("order_manager")
        c.post(f"/api/admin/orders/{o1.reference}/status/", {"status": "confirmed"}, format="json")
        self.assertEqual(c.get("/api/admin/orders/?status=confirmed").json()["count"], 1)
        self.assertEqual(c.get("/api/admin/orders/?status=pending&status=confirmed").json()["count"], 2)
        self.assertEqual(c.get(f"/api/admin/orders/?q={o1.reference[-4:]}").json()["count"], 1)
        res = c.patch(f"/api/admin/orders/{o1.reference.lower()}/", {"notes": "Gift wrap", "total": "1.00"}, format="json")
        self.assertEqual(res.status_code, 200)
        o1.refresh_from_db()
        self.assertEqual(o1.notes, "Gift wrap")
        self.assertNotEqual(o1.total, Decimal("1.00"))


class InventoryTests(AdminTestCase):
    def test_arrival_damage_and_count(self):
        p = Product.objects.get(slug="solis-espresso-tote")
        c = self.as_("inventory_manager")
        start = p.stock
        c.post("/api/admin/inventory/adjust/", {"product": p.pk, "reason": "arrival", "quantity": 10, "note": "PO-12"}, format="json")
        c.post("/api/admin/inventory/adjust/", {"product": p.pk, "reason": "damaged", "quantity": 3}, format="json")
        p.refresh_from_db()
        self.assertEqual(p.stock, start + 7)
        too_many = c.post("/api/admin/inventory/adjust/", {"product": p.pk, "reason": "damaged", "quantity": 999}, format="json")
        self.assertEqual(too_many.status_code, 400)
        c.post("/api/admin/inventory/adjust/", {"product": p.pk, "reason": "adjustment", "quantity": 4}, format="json")
        p.refresh_from_db()
        self.assertEqual(p.stock, 4)
        moves = c.get(f"/api/admin/inventory/movements/?product={p.pk}").json()["results"]
        self.assertEqual([m["change"] for m in moves][:3], [4 - (start + 7), -3, 10])
        self.assertEqual(ActivityLog.objects.filter(module="inventory").count(), 3)

    def test_summary_valuation(self):
        Product.objects.update(stock=0, cost_price=None)
        Product.objects.filter(slug="solis-espresso-tote").update(stock=2, cost_price=Decimal("100.00"))
        Product.objects.filter(slug="celeste-sculpted-hoops").update(stock=3)  # no cost: valued at price
        data = self.as_("inventory_manager").get("/api/admin/inventory/summary/").json()
        self.assertEqual(data["units"], 5)
        self.assertEqual(Decimal(str(data["cost_value"])), Decimal("200.00") + 3 * Decimal("128.00"))
        self.assertEqual(data["out_of_stock"], 6)


class CustomerAndDashboardTests(AdminTestCase):
    def test_customer_totals_and_deactivate(self):
        self.place_order(user=self.customer)
        c = self.as_("store_manager")
        rows = c.get("/api/admin/customers/?q=efua").json()["results"]
        self.assertEqual(rows[0]["order_count"], 1)
        self.assertGreater(Decimal(str(rows[0]["total_spent"])), 0)
        detail = c.get(f"/api/admin/customers/{self.customer.pk}/").json()
        self.assertEqual(len(detail["orders"]), 1)
        self.assertEqual(detail["addresses"][0]["city"], "Accra")
        self.assertNotIn(self.users["store_manager"].email, [r["email"] for r in c.get("/api/admin/customers/").json()["results"]])
        c.patch(f"/api/admin/customers/{self.customer.pk}/", {"is_active": False}, format="json")
        login = APIClient().post("/api/auth/login/", {"email": "c@x.com", "password": "Shopper2026"}, format="json")
        self.assertEqual(login.status_code, 400)

    def test_dashboard(self):
        order = self.place_order(quantity=2)
        self.place_order(product_slug="solis-espresso-tote")
        cancelled = self.place_order()
        self.as_("order_manager").post(f"/api/admin/orders/{cancelled.reference}/status/", {"status": "cancelled"}, format="json")
        data = self.as_("finance_manager").get("/api/admin/dashboard/").json()
        self.assertEqual(data["totals"]["orders"], 2)
        self.assertEqual(Decimal(str(data["totals"]["revenue"])), order.total + Order.objects.exclude(pk__in=[order.pk, cancelled.pk]).get().total)
        self.assertEqual(data["range"]["interval"], "day")
        self.assertEqual(len(data["series"]), 30)
        self.assertEqual(sum(p["orders"] for p in data["series"]), 2)
        self.assertEqual(data["best_sellers"][0]["name"], "Celeste Sculpted Hoops")
        counts = {r["status"]: r["count"] for r in data["orders_by_status"]}
        self.assertEqual(counts["cancelled"], 1)
        self.assertEqual(len(data["orders_by_status"]), 11)
        yearly = self.as_("finance_manager").get("/api/admin/dashboard/?from=2025-01-01&to=2026-12-31").json()
        self.assertEqual(yearly["range"]["interval"], "month")


class StaffTests(AdminTestCase):
    def test_create_staff_sends_set_password_email(self):
        with self.captureOnCommitCallbacks(execute=True):
            res = self.as_("super_admin").post(
                "/api/admin/staff/",
                {"email": "New.Staff@x.com", "first_name": "Kofi", "role": "order_manager"},
                format="json",
            )
        self.assertEqual(res.status_code, 201, res.content)
        user = User.objects.get(email="new.staff@x.com")
        self.assertTrue(user.is_staff)
        self.assertFalse(user.has_usable_password())
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("/reset-password/", mail.outbox[0].body)
        self.assertEqual(res.json()["access"]["orders"], "manage")

    def test_guards(self):
        me = self.users["super_admin"]
        c = self.as_("super_admin")
        self.assertEqual(c.patch(f"/api/admin/staff/{me.pk}/", {"role": "order_manager"}, format="json").status_code, 400)
        # Demoting the only other super admin is fine while I remain; deactivating the last one isn't.
        other = User.objects.create_user(username="s2@x.com", email="s2@x.com", password="x", is_staff=True, role="super_admin")
        self.assertEqual(c.patch(f"/api/admin/staff/{other.pk}/", {"role": "store_manager"}, format="json").status_code, 200)
        self.client.force_authenticate(other)
        other.role = "super_admin"
        other.save()
        me_res = self.client.patch(f"/api/admin/staff/{me.pk}/", {"is_active": False}, format="json")
        self.assertEqual(me_res.status_code, 200)
        last = self.client.patch(f"/api/admin/staff/{other.pk}/", {"role": "store_manager"}, format="json")
        self.assertEqual(last.status_code, 400)

    def test_change_role_and_custom_access_is_logged(self):
        target = self.users["finance_manager"]
        res = self.as_("super_admin").patch(
            f"/api/admin/staff/{target.pk}/", {"admin_modules": {"orders": "manage", "dashboard": "view"}}, format="json"
        )
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(res.json()["access"], {"orders": "manage", "dashboard": "view"})
        self.assertTrue(ActivityLog.objects.filter(action="permissions").exists())
        bad = self.as_("super_admin").patch(f"/api/admin/staff/{target.pk}/", {"admin_modules": {"orders": "god"}}, format="json")
        self.assertEqual(bad.status_code, 400)

    def test_roles_and_send_reset_and_login_logged(self):
        roles = self.as_("super_admin").get("/api/admin/roles/").json()
        self.assertEqual(len(roles["roles"]), 5)
        res = self.as_("super_admin").post(f"/api/admin/staff/{self.users['store_manager'].pk}/send-reset/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(len(mail.outbox), 1)
        APIClient().post("/api/auth/login/", {"email": "store_manager@x.com", "password": "Staff2026pass"}, format="json")
        self.assertTrue(ActivityLog.objects.filter(action="login", actor_email="store_manager@x.com").exists())
        log = self.as_("super_admin").get("/api/admin/activity/?module=staff").json()
        self.assertGreaterEqual(log["count"], 2)


class PasswordResetTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()
        self.user = User.objects.create_user(username="ama@x.com", email="ama@x.com", password="OldPass2026", first_name="Ama")

    def link_parts(self):
        uid, token = re.search(r"/reset-password/([^/\s]+)/([^/\s]+)", mail.outbox[-1].body).groups()
        return uid, token

    def test_request_does_not_reveal_accounts(self):
        known = self.client.post("/api/auth/password-reset/", {"email": "AMA@x.com"}, format="json")
        unknown = self.client.post("/api/auth/password-reset/", {"email": "nobody@x.com"}, format="json")
        self.assertEqual(known.status_code, 200)
        self.assertEqual(known.json(), unknown.json())
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("Hi Ama", mail.outbox[0].body)

    def test_reset_sets_password_once(self):
        self.client.post("/api/auth/password-reset/", {"email": "ama@x.com"}, format="json")
        uid, token = self.link_parts()
        weak = self.client.post("/api/auth/password-reset/confirm/", {"uid": uid, "token": token, "password": "123"}, format="json")
        self.assertEqual(weak.status_code, 400)
        self.assertIn("password", weak.json())
        ok = self.client.post("/api/auth/password-reset/confirm/", {"uid": uid, "token": token, "password": "NewPass2026!"}, format="json")
        self.assertEqual(ok.status_code, 200)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password("NewPass2026!"))
        again = self.client.post("/api/auth/password-reset/confirm/", {"uid": uid, "token": token, "password": "Other2026!!"}, format="json")
        self.assertEqual(again.status_code, 400)

    def test_bad_links(self):
        res = self.client.post("/api/auth/password-reset/confirm/", {"uid": "zzz", "token": "nope", "password": "NewPass2026!"}, format="json")
        self.assertEqual(res.status_code, 400)
        self.assertIn("invalid or has expired", res.json()["detail"])
