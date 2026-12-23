from decimal import Decimal

from django.test import override_settings

from apps.products.models import Bundle, Product
from apps.products.tests import CatalogTestCase

from .models import Order, PromoCode

CHAIN = {"Length": "45cm"}
WIG_OPTIONS = {"Length": '22"', "Lace Type": "13x6 HD Invisible Lace", "Cap Size": 'Medium (22.5")'}
STORE = {"CURRENCY": "USD", "FREE_SHIPPING_THRESHOLD": "200", "FLAT_SHIPPING": "15", "TAX_RATE": "0.08"}


@override_settings(STORE=STORE)
class OrderTests(CatalogTestCase):
    def setUp(self):
        super().setUp()
        self.wig = Product.objects.get(slug="lumiere-22-body-wave")  # 285.00, has options
        self.hoops = Product.objects.get(slug="celeste-sculpted-hoops")  # 128.00, no options
        self.chain = Product.objects.get(slug="solstice-herringbone-chain")  # 118.00

    def checkout(self, items, **extra):
        body = {
            "email": "Ama@Example.com",
            "phone": "+233 20 000 0000",
            "first_name": "Ama",
            "last_name": "Mensah",
            "street": "1 Oxford St",
            "city": "Accra",
            "postal_code": "00233",
            "payment_method": "cash_delivery",
            "items": items,
            **extra,
        }
        return self.client.post("/api/orders/", body, format="json")

    def test_order_totals_are_computed_by_the_server(self):
        res = self.checkout([{"product_id": self.wig.pk, "quantity": 1, "options": WIG_OPTIONS}, {"product_id": self.hoops.pk, "quantity": 1}])
        self.assertEqual(res.status_code, 201, res.content)
        data = res.json()
        self.assertEqual(data["subtotal"], 413.0)
        self.assertEqual(data["shipping"], 0.0)  # over 200
        self.assertEqual(data["tax"], 33.04)
        self.assertEqual(data["total"], 446.04)
        self.assertTrue(data["reference"].startswith("SC-"))
        order = Order.objects.get(reference=data["reference"])
        self.assertEqual(order.email, "ama@example.com")
        self.assertEqual(order.items.count(), 2)

    def test_flat_shipping_under_threshold(self):
        data = self.checkout([{"product_id": self.chain.pk, "quantity": 1, "options": CHAIN}]).json()
        self.assertEqual(data["shipping"], 15.0)
        self.assertEqual(data["total"], round(118 + 15 + 118 * 0.08, 2))

    def test_stock_is_reserved_and_enforced(self):
        Product.objects.filter(pk=self.hoops.pk).update(stock=2)
        self.assertEqual(self.checkout([{"product_id": self.hoops.pk, "quantity": 2}]).status_code, 201)
        self.hoops.refresh_from_db()
        self.assertEqual(self.hoops.stock, 0)
        res = self.checkout([{"product_id": self.hoops.pk, "quantity": 1}])
        self.assertEqual(res.status_code, 400)
        self.assertIn("sold out", str(res.json()))

    def test_options_are_validated(self):
        res = self.checkout([{"product_id": self.wig.pk, "quantity": 1, "options": {**WIG_OPTIONS, "Length": '99"'}}])
        self.assertEqual(res.status_code, 400)
        res = self.checkout([{"product_id": self.wig.pk, "quantity": 1, "options": {"Length": '22"'}}])
        self.assertEqual(res.status_code, 400)

    def test_promo_code_applies_and_counts_use(self):
        data = self.checkout([{"product_id": self.hoops.pk, "quantity": 2}], promo_code="welcome10").json()
        self.assertEqual(data["subtotal"], 256.0)
        self.assertEqual(data["discount"], 25.6)
        self.assertEqual(data["promoCode"], "WELCOME10")
        self.assertEqual(PromoCode.objects.get(code="WELCOME10").times_used, 1)

    def test_bad_promo_is_rejected(self):
        res = self.checkout([{"product_id": self.hoops.pk, "quantity": 1}], promo_code="NOPE")
        self.assertEqual(res.status_code, 400)
        PromoCode.objects.create(code="ONCE", percent_off=20, max_uses=1)
        PromoCode.objects.filter(code="ONCE").update(times_used=1)
        res = self.client.post("/api/orders/promo/", {"code": "once", "subtotal": "100"}, format="json")
        self.assertEqual(res.status_code, 400)

    def test_bundle_discount_needs_the_whole_bundle(self):
        bundle = Bundle.objects.get()
        items = [
            {"product_id": bi.product_id, "quantity": 1, "bundle_id": bundle.pk, "options": CHAIN if bi.product_id == self.chain.pk else {}}
            for bi in bundle.items.all()
        ]
        full = sum(bi.product.price for bi in bundle.items.select_related("product"))
        data = self.client.post("/api/orders/quote/", {"items": items}, format="json").json()
        self.assertAlmostEqual(Decimal(str(data["subtotal"])), (full * Decimal("0.85")).quantize(Decimal("0.01")), places=1)
        self.assertEqual(data["warnings"], [])

        partial = self.client.post("/api/orders/quote/", {"items": items[:1]}, format="json").json()
        self.assertEqual(partial["subtotal"], float(bundle.items.first().product.price))
        self.assertEqual(len(partial["warnings"]), 1)

    def test_signed_in_customer_sees_own_orders_and_guests_can_track(self):
        from apps.users.models import User

        user = User.objects.create_user(username="b@x.com", email="b@x.com", password="pass12345")
        self.client.force_authenticate(user)
        ref = self.checkout([{"product_id": self.chain.pk, "quantity": 1, "options": CHAIN}]).json()["reference"]
        mine = self.client.get("/api/orders/").json()
        self.assertEqual([o["reference"] for o in mine], [ref])

        self.client.force_authenticate(None)
        self.assertIn(self.client.get("/api/orders/").status_code, (401, 403))
        ok = self.client.get(f"/api/orders/track/?reference={ref.lower()}&email=AMA@example.com")
        self.assertEqual(ok.status_code, 200)
        wrong = self.client.get(f"/api/orders/track/?reference={ref}&email=someone@else.com")
        self.assertEqual(wrong.status_code, 404)

    def test_empty_and_unknown_items(self):
        self.assertEqual(self.checkout([]).status_code, 400)
        self.assertEqual(self.checkout([{"product_id": 99999, "quantity": 1}]).status_code, 400)
