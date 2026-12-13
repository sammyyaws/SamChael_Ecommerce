from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient

from .models import Subscriber, User


class AuthFlowTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()

    def register(self, **overrides):
        body = {"full_name": "Ama Mensah", "email": "Ama@Example.com", "password": "Lace2026secure", "marketing_opt_in": True}
        return self.client.post("/api/auth/register/", {**body, **overrides}, format="json")

    def test_register_signs_in_and_subscribes(self):
        res = self.register()
        self.assertEqual(res.status_code, 201, res.content)
        self.assertEqual(res.json(), {"id": res.json()["id"], "email": "ama@example.com", "fullName": "Ama Mensah", "isStaff": False})
        self.assertEqual(self.client.get("/api/auth/me/").json()["email"], "ama@example.com")
        self.assertTrue(Subscriber.objects.filter(email="ama@example.com").exists())

    def test_duplicate_email_and_weak_password(self):
        self.register()
        self.client.post("/api/auth/logout/")
        self.assertEqual(self.register(email="AMA@example.com").status_code, 400)
        self.assertEqual(self.register(email="new@example.com", password="12345678").status_code, 400)

    def test_login_logout(self):
        User.objects.create_user(username="ama@example.com", email="ama@example.com", password="Lace2026secure")
        bad = self.client.post("/api/auth/login/", {"email": "ama@example.com", "password": "wrong"}, format="json")
        self.assertEqual(bad.status_code, 400)
        ok = self.client.post("/api/auth/login/", {"email": "AMA@example.com", "password": "Lace2026secure"}, format="json")
        self.assertEqual(ok.status_code, 200)
        self.assertEqual(self.client.get("/api/auth/me/").status_code, 200)
        self.client.post("/api/auth/logout/")
        me = self.client.get("/api/auth/me/")
        self.assertEqual(me.status_code, 200)
        self.assertIsNone(me.json())

    def test_csrf_is_required_from_a_browser(self):
        browser = APIClient(enforce_csrf_checks=True)
        body = {"email": "x@example.com", "password": "nope"}
        self.assertEqual(browser.post("/api/auth/login/", body, format="json").status_code, 403)
        browser.get("/api/auth/csrf/")
        token = browser.cookies["csrftoken"].value
        res = browser.post("/api/auth/login/", body, format="json", HTTP_X_CSRFTOKEN=token)
        self.assertEqual(res.status_code, 400)  # past CSRF, wrong password

    def test_newsletter_is_idempotent(self):
        for _ in range(2):
            res = self.client.post("/api/newsletter/", {"email": "Fan@Example.com"}, format="json")
            self.assertEqual(res.status_code, 201)
        self.assertEqual(Subscriber.objects.filter(email="fan@example.com").count(), 1)
