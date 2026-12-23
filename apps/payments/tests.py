import hashlib
import hmac
import json
from datetime import timedelta
from decimal import Decimal
from unittest import mock

from django.core import mail
from django.test import override_settings
from rest_framework.test import APIClient

from apps.backoffice.tests import STORE, AdminTestCase
from apps.notifications.models import Notification
from apps.orders.models import Campaign, Order, PromoCode
from apps.products.models import Category, Product
from apps.store.models import DeliveryZone, PickupLocation, StoreSettings

from .models import Payment

SECRET = "sk_test_123"
ADDRESS = {"street": "2 Ring Rd", "city": "Accra", "postal_code": "00233"}


def checkout_body(product, **extra):
    return {
        "email": "efua@example.com",
        "phone": "+233200000000",
        "first_name": "Efua",
        "last_name": "Boateng",
        "payment_method": "cash_delivery",
        "items": [{"product_id": product.pk, "quantity": 1}],
        **ADDRESS,
        **extra,
    }


class FakePaystack:
    """Stands in for the Paystack API."""

    def __init__(self):
        self.calls = []
        self.verify_status = "success"

    def __call__(self, method, path, body=None):
        self.calls.append((method, path, body))
        if path == "/transaction/initialize":
            return {"authorization_url": f"https://checkout.paystack.com/{body['reference']}", "reference": body["reference"]}
        if path.startswith("/transaction/verify/"):
            ref = path.rsplit("/", 1)[1]
            payment = Payment.objects.get(reference=ref)
            return {"id": 991, "status": self.verify_status, "amount": int(payment.amount * 100), "currency": payment.currency, "channel": "mobile_money", "reference": ref}
        if path == "/refund":
            return {"id": 555, "status": "processed"}
        raise AssertionError(path)


@override_settings(STORE=STORE, PAYSTACK_SECRET_KEY=SECRET, FRONTEND_URL="http://shop.test")
class OnlinePaymentTests(AdminTestCase):
    def setUp(self):
        super().setUp()
        self.fake = FakePaystack()
        patcher = mock.patch("apps.payments.paystack._request", self.fake)
        patcher.start()
        self.addCleanup(patcher.stop)
        self.hoops = Product.objects.get(slug="celeste-sculpted-hoops")

    def place(self, method="momo"):
        res = APIClient().post("/api/orders/", checkout_body(self.hoops, payment_method=method), format="json")
        self.assertEqual(res.status_code, 201, res.content)
        return res.json()

    def test_momo_checkout_returns_paystack_link_then_verifies(self):
        data = self.place("momo")
        self.assertTrue(data["payment"]["authorizationUrl"].startswith("https://checkout.paystack.com/PAY-"))
        init = self.fake.calls[0][2]
        self.assertEqual(init["channels"], ["mobile_money"])
        self.assertEqual(init["amount"], int(Decimal(str(data["total"])) * 100))
        self.assertIn("http://shop.test/checkout/complete?reference=PAY-", init["callback_url"])
        self.assertEqual(Order.objects.get(reference=data["reference"]).payment_status, "pending")

        res = APIClient().get(f"/api/payments/verify/?reference={data['payment']['reference']}").json()
        self.assertEqual(res["status"], "success")
        self.assertEqual(res["paymentStatus"], "paid")
        self.assertTrue(Notification.objects.filter(kind="payment_received").exists())
        # Verifying again does nothing new.
        APIClient().get(f"/api/payments/verify/?reference={data['payment']['reference']}")
        self.assertEqual(Payment.objects.filter(status="success").count(), 1)

    def test_failed_payment_and_retry(self):
        self.fake.verify_status = "failed"
        data = self.place("card")
        self.assertEqual(self.fake.calls[0][2]["channels"], ["card"])
        res = APIClient().get(f"/api/payments/verify/?reference={data['payment']['reference']}").json()
        self.assertEqual(res["paymentStatus"], "failed")
        retry = APIClient().post(f"/api/orders/{data['reference']}/pay/", {"email": "EFUA@example.com"}, format="json")
        self.assertEqual(retry.status_code, 200, retry.content)
        self.assertNotEqual(retry.json()["reference"], data["payment"]["reference"])
        wrong = APIClient().post(f"/api/orders/{data['reference']}/pay/", {"email": "x@example.com"}, format="json")
        self.assertEqual(wrong.status_code, 404)

    def test_webhook_needs_valid_signature_and_checks_amount(self):
        data = self.place("momo")
        payment = Payment.objects.get(reference=data["payment"]["reference"])
        event = {"event": "charge.success", "data": {"id": 7, "reference": payment.reference, "status": "success", "amount": int(payment.amount * 100), "currency": payment.currency}}
        body = json.dumps(event).encode()
        bad = APIClient().post("/api/payments/paystack/webhook/", body, content_type="application/json", HTTP_X_PAYSTACK_SIGNATURE="nope")
        self.assertEqual(bad.status_code, 401)
        sig = hmac.new(SECRET.encode(), body, hashlib.sha512).hexdigest()
        ok = APIClient().post("/api/payments/paystack/webhook/", body, content_type="application/json", HTTP_X_PAYSTACK_SIGNATURE=sig)
        self.assertEqual(ok.status_code, 200)
        self.assertEqual(Order.objects.get(reference=data["reference"]).payment_status, "paid")

        short = self.place("momo")
        p2 = Payment.objects.get(reference=short["payment"]["reference"])
        event = {"event": "charge.success", "data": {"reference": p2.reference, "status": "success", "amount": 100, "currency": p2.currency}}
        body = json.dumps(event).encode()
        sig = hmac.new(SECRET.encode(), body, hashlib.sha512).hexdigest()
        APIClient().post("/api/payments/paystack/webhook/", body, content_type="application/json", HTTP_X_PAYSTACK_SIGNATURE=sig)
        self.assertEqual(Order.objects.get(reference=short["reference"]).payment_status, "failed")

    def test_refund_through_paystack_moves_cancelled_order_to_refunded(self):
        data = self.place("momo")
        APIClient().get(f"/api/payments/verify/?reference={data['payment']['reference']}")
        c = self.as_("super_admin")
        c.post(f"/api/admin/orders/{data['reference']}/status/", {"status": "cancelled", "note": "Out of stock"}, format="json")
        res = c.post(f"/api/admin/orders/{data['reference']}/refund/", {"note": "Sorry"}, format="json")
        self.assertEqual(res.status_code, 200, res.content)
        order = Order.objects.get(reference=data["reference"])
        self.assertEqual(order.status, "refunded")
        self.assertEqual(order.payment_status, "refunded")
        self.assertEqual(order.amount_refunded, order.total)
        self.assertEqual(self.fake.calls[-1][1], "/refund")
        self.assertEqual(Payment.objects.get(kind="refund").status, "success")

    def test_online_methods_hidden_without_keys(self):
        with override_settings(PAYSTACK_SECRET_KEY=""):
            info = APIClient().get("/api/store/").json()
            self.assertFalse(info["paymentMethods"]["momo"])
            res = APIClient().post("/api/orders/", checkout_body(self.hoops, payment_method="momo"), format="json")
            self.assertEqual(res.status_code, 400)
            self.assertIn("payment_method", res.json())


@override_settings(STORE=STORE)
class CashAndFulfilmentTests(AdminTestCase):
    def setUp(self):
        super().setUp()
        self.hoops = Product.objects.get(slug="celeste-sculpted-hoops")  # 128.00
        self.accra = DeliveryZone.objects.create(name="Accra", fee=Decimal("20"), free_over=Decimal("300"), estimated_days="1–2 days")
        self.kumasi = DeliveryZone.objects.create(name="Kumasi", fee=Decimal("45"))
        self.shop = PickupLocation.objects.create(name="Osu Studio", address="12 Oxford St, Osu", opening_hours="Mon–Sat 10–7")

    def test_zone_fee_and_free_over(self):
        res = APIClient().post("/api/orders/", checkout_body(self.hoops, delivery_zone=self.kumasi.pk), format="json").json()
        self.assertEqual(res["shipping"], 45.0)
        self.assertEqual(res["deliveryZone"], "Kumasi")
        two = checkout_body(self.hoops, delivery_zone=self.accra.pk)
        two["items"][0]["quantity"] = 3  # 384 ≥ 300
        self.assertEqual(APIClient().post("/api/orders/", two, format="json").json()["shipping"], 0.0)
        missing = APIClient().post("/api/orders/", checkout_body(self.hoops), format="json")
        self.assertIn("delivery_zone", missing.json())

    def test_pickup_order_code_and_collection(self):
        body = checkout_body(self.hoops, fulfilment_method="pickup", pickup_location=self.shop.pk, payment_method="cash_pickup", street="", city="")
        with self.captureOnCommitCallbacks(execute=True):
            res = APIClient().post("/api/orders/", body, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        data = res.json()
        self.assertEqual(data["shipping"], 0.0)
        self.assertEqual(data["pickupLocation"]["name"], "Osu Studio")
        ref = data["reference"]
        self.assertIn("store pickup at Osu Studio", mail.outbox[-1].body)

        c = self.as_("order_manager")
        for step in ["confirmed", "processing", "ready", "ready_for_pickup"]:
            with self.captureOnCommitCallbacks(execute=True):
                r = c.post(f"/api/admin/orders/{ref}/status/", {"status": step}, format="json")
            self.assertEqual(r.status_code, 200, r.content)
        order = Order.objects.get(reference=ref)
        self.assertRegex(order.pickup_code, r"^\d{6}$")
        self.assertIn(order.pickup_code, mail.outbox[-1].body)
        tracked = APIClient().get(f"/api/orders/track/?reference={ref}&email=efua@example.com").json()
        self.assertEqual(tracked["pickupCode"], order.pickup_code)

        wrong = c.post(f"/api/admin/orders/{ref}/status/", {"status": "picked_up", "pickup_code": "000000"}, format="json")
        self.assertEqual(wrong.status_code, 400)
        found = c.get(f"/api/admin/pickups/lookup/?code={order.pickup_code}").json()
        self.assertEqual(found["reference"], ref)
        done = c.post(f"/api/admin/pickups/{ref}/collect/", {"code": order.pickup_code, "collected_by": "Efua B.", "collect_cash": True}, format="json")
        self.assertEqual(done.status_code, 200, done.content)
        order.refresh_from_db()
        self.assertEqual(order.status, "picked_up")
        self.assertEqual(order.payment_status, "paid")
        self.assertEqual(order.handed_over_by, self.users["order_manager"])
        self.assertEqual(order.collected_by, "Efua B.")

    def test_cash_on_pickup_not_allowed_for_delivery(self):
        res = APIClient().post("/api/orders/", checkout_body(self.hoops, delivery_zone=self.accra.pk, payment_method="cash_pickup"), format="json")
        self.assertEqual(res.status_code, 400)

    def test_record_cash_and_delivery_details(self):
        ref = APIClient().post("/api/orders/", checkout_body(self.hoops, delivery_zone=self.accra.pk), format="json").json()["reference"]
        c = self.as_("order_manager")
        rider = c.post("/api/admin/riders/", {"name": "Kwame", "phone": "+233 24 000 0000"}, format="json").json()
        res = c.patch(f"/api/admin/orders/{ref}/delivery/", {"rider": rider["id"], "tracking_number": "TRK1"}, format="json")
        self.assertEqual(res.status_code, 200, res.content)
        for step in ["confirmed", "processing", "ready", "shipped"]:
            with self.captureOnCommitCallbacks(execute=True):
                c.post(f"/api/admin/orders/{ref}/status/", {"status": step}, format="json")
        self.assertIn("Kwame", mail.outbox[-1].body)
        c.post(f"/api/admin/orders/{ref}/delivery/failed/", {"note": "No one home"}, format="json")
        c.post(f"/api/admin/orders/{ref}/status/", {"status": "delivered", "received_by": "Sister"}, format="json")
        finance = self.as_("finance_manager")
        paid = finance.post(f"/api/admin/orders/{ref}/record-payment/", {"method": "cash", "note": "Rider collected"}, format="json")
        self.assertEqual(paid.status_code, 200, paid.content)
        order = Order.objects.get(reference=ref)
        self.assertEqual((order.payment_status, order.received_by, order.failed_deliveries), ("paid", "Sister", 1))
        again = finance.post(f"/api/admin/orders/{ref}/record-payment/", {"method": "cash"}, format="json")
        self.assertEqual(again.status_code, 400)

    def test_store_info(self):
        info = APIClient().get("/api/store/").json()
        self.assertEqual([z["name"] for z in info["deliveryZones"]], ["Accra", "Kumasi"])
        self.assertEqual(info["pickupLocations"][0]["name"], "Osu Studio")
        self.assertTrue(info["paymentMethods"]["cashOnPickup"])


@override_settings(STORE=STORE)
class PromoAndAlertTests(AdminTestCase):
    def setUp(self):
        super().setUp()
        self.hoops = Product.objects.get(slug="celeste-sculpted-hoops")  # 128, earrings
        self.tote = Product.objects.get(slug="solis-espresso-tote")  # 340, bags

    def quote(self, code, *products):
        items = [{"product_id": p.pk, "quantity": 1} for p in products]
        return APIClient().post("/api/orders/quote/", {"items": items, "promo_code": code}, format="json")

    def test_fixed_capped_and_scoped_codes(self):
        PromoCode.objects.create(code="TAKE50", discount_type="fixed", amount_off=Decimal("50"))
        PromoCode.objects.create(code="HALF", percent_off=50, max_discount=Decimal("40"))
        bags = PromoCode.objects.create(code="BAGS20", percent_off=20)
        bags.categories.add(Category.objects.get(slug="bags"))
        self.assertEqual(self.quote("TAKE50", self.hoops).json()["discount"], 50.0)
        self.assertEqual(self.quote("HALF", self.hoops, self.tote).json()["discount"], 40.0)
        self.assertEqual(self.quote("BAGS20", self.hoops, self.tote).json()["discount"], 68.0)
        self.assertEqual(self.quote("BAGS20", self.hoops).status_code, 400)

    def test_campaign_switches_codes_off(self):
        camp = Campaign.objects.create(name="Black Friday", is_active=False)
        PromoCode.objects.create(code="BF", percent_off=10, campaign=camp)
        self.assertEqual(self.quote("BF", self.hoops).status_code, 400)
        camp.is_active = True
        camp.save()
        self.assertEqual(self.quote("BF", self.hoops).status_code, 200)

    def test_new_order_and_low_stock_alerts_email_staff(self):
        settings_row = StoreSettings.get()
        settings_row.staff_alert_emails = "owner@samchael.com, ops@samchael.com"
        settings_row.save()
        Product.objects.filter(pk=self.hoops.pk).update(stock=6, low_stock_threshold=5)
        with self.captureOnCommitCallbacks(execute=True):
            APIClient().post("/api/orders/", checkout_body(self.hoops), format="json")
        kinds = set(Notification.objects.values_list("kind", flat=True))
        self.assertEqual(kinds, {"new_order", "low_stock"})
        staff_mail = [m for m in mail.outbox if "owner@samchael.com" in m.to]
        self.assertEqual(len(staff_mail), 2)
        customer = [m for m in mail.outbox if m.to == ["efua@example.com"]]
        self.assertIn("We've received your order", customer[0].subject)

        bell = self.as_("inventory_manager").get("/api/admin/notifications/").json()
        self.assertEqual([n["kind"] for n in bell["results"]], ["low_stock"])  # no orders access
        self.assertEqual(bell["unread"], 1)
        self.as_("inventory_manager").post("/api/admin/notifications/read-all/")
        self.assertEqual(self.as_("inventory_manager").get("/api/admin/notifications/").json()["unread"], 0)


@override_settings(STORE=STORE, PAYSTACK_SECRET_KEY=SECRET, FRONTEND_URL="http://shop.test")
class ReleaseUnpaidOrdersTests(AdminTestCase):
    def setUp(self):
        super().setUp()
        patcher = mock.patch("apps.payments.paystack._request", FakePaystack())
        patcher.start()
        self.addCleanup(patcher.stop)
        self.hoops = Product.objects.get(slug="celeste-sculpted-hoops")

    def place(self, method):
        res = APIClient().post("/api/orders/", checkout_body(self.hoops, payment_method=method), format="json")
        self.assertEqual(res.status_code, 201, res.content)
        order = Order.objects.get(reference=res.json()["reference"])
        Order.objects.filter(pk=order.pk).update(created_at=order.created_at - timedelta(hours=30))
        return order

    def test_only_old_online_orders_are_cancelled_and_restocked(self):
        from django.core.management import call_command

        store = StoreSettings.get()
        store.unpaid_order_hours = 24
        store.save()
        momo = self.place("momo")
        cash = self.place("cash_delivery")
        fresh = APIClient().post("/api/orders/", checkout_body(self.hoops, payment_method="card"), format="json").json()
        stock = Product.objects.get(pk=self.hoops.pk).stock

        call_command("release_unpaid_orders", stdout=open("/dev/null", "w"))

        self.assertEqual(Order.objects.get(pk=momo.pk).status, "cancelled")
        self.assertEqual(Order.objects.get(pk=cash.pk).status, "pending")
        self.assertEqual(Order.objects.get(reference=fresh["reference"]).status, "pending")
        self.assertEqual(Product.objects.get(pk=self.hoops.pk).stock, stock + 1)
