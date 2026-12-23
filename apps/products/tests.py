from django.core.cache import cache
from django.core.management import call_command
from django.test import TestCase
from rest_framework.test import APIClient

from apps.users.models import User

from .models import Product, Review


class CatalogTestCase(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_catalog", no_delivery=True, verbosity=0)

    def setUp(self):
        cache.clear()
        self.client = APIClient()


class ProductApiTests(CatalogTestCase):
    def test_list_shape_matches_frontend_type(self):
        res = self.client.get("/api/products/?vertical=wigs")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()["count"], 2)
        p = res.json()["results"][0]
        for key in ["id", "slug", "sku", "name", "category", "vertical", "specs", "price", "images", "inStock", "options", "attributes"]:
            self.assertIn(key, p)
        self.assertIsInstance(p["price"], float)
        self.assertIsInstance(p["id"], str)
        self.assertNotIn("compareAtPrice", p)  # optional keys are omitted, not null

    def test_attribute_filters_or_within_key_and_across_keys(self):
        one = self.client.get("/api/products/?texture=body-wave").json()
        self.assertEqual([p["slug"] for p in one["results"]], ["lumiere-22-body-wave"])
        either = self.client.get("/api/products/?texture=body-wave&texture=silky-straight").json()
        self.assertEqual(either["count"], 2)
        both = self.client.get("/api/products/?texture=silky-straight&length=22").json()
        self.assertEqual(both["count"], 0)

    def test_sorting_and_pagination(self):
        prices = [p["price"] for p in self.client.get("/api/products/?ordering=price-asc&page_size=100").json()["results"]]
        self.assertEqual(prices, sorted(prices))
        page = self.client.get("/api/products/?page_size=3&page=2").json()
        self.assertEqual(page["count"], 8)
        self.assertEqual(len(page["results"]), 3)
        self.assertEqual(self.client.get("/api/products/?ordering=bogus").status_code, 400)

    def test_lookup_by_slugs_and_ids(self):
        res = self.client.get("/api/products/?slug=solis-espresso-tote&slug=etoile-champagne-watch").json()
        self.assertEqual(res["count"], 2)
        first_id = Product.objects.get(slug="solis-espresso-tote").pk
        self.assertEqual(self.client.get(f"/api/products/?id={first_id}").json()["count"], 1)
        self.assertEqual(self.client.get("/api/products/?id=abc").status_code, 400)

    def test_inactive_products_are_hidden(self):
        Product.objects.filter(slug="solis-espresso-tote").update(is_active=False)
        self.assertEqual(self.client.get("/api/products/solis-espresso-tote/").status_code, 404)
        self.assertEqual(self.client.get("/api/products/").json()["count"], 7)

    def test_rating_counts_only_approved_reviews(self):
        product = Product.objects.get(slug="sienna-chestnut-blunt-bob")
        Review.objects.create(product=product, author_name="A", rating=4, body="Good", is_approved=True)
        Review.objects.create(product=product, author_name="B", rating=1, body="Hidden", is_approved=False)
        data = self.client.get(f"/api/products/{product.slug}/").json()
        self.assertEqual(data["reviewCount"], 1)
        self.assertEqual(data["rating"], 4.0)


class FilterAndContentTests(CatalogTestCase):
    def test_filters_have_counts(self):
        groups = self.client.get("/api/filters/?vertical=jewelry").json()
        material = next(g for g in groups if g["id"] == "material")
        counts = {o["value"]: o["count"] for o in material["options"]}
        self.assertEqual(counts["vermeil"], 3)
        self.assertEqual(self.client.get("/api/filters/?vertical=shoes").status_code, 400)

    def test_bundles_and_categories(self):
        bundle = self.client.get("/api/bundles/").json()[0]
        self.assertEqual(len(bundle["productSlugs"]), 3)
        self.assertEqual(bundle["discountPercent"], 15)
        self.assertEqual(len(self.client.get("/api/categories/").json()), 5)


class ReviewApiTests(CatalogTestCase):
    def test_anonymous_cannot_post(self):
        res = self.client.post("/api/reviews/", {"product": "solis-espresso-tote", "rating": 5, "body": "Love it"}, format="json")
        self.assertIn(res.status_code, (401, 403))

    def test_signed_in_review_waits_for_approval(self):
        user = User.objects.create_user(username="a@x.com", email="a@x.com", password="pass12345", first_name="Ama")
        self.client.force_authenticate(user)
        res = self.client.post("/api/reviews/", {"product": "solis-espresso-tote", "rating": 5, "body": "Love it"}, format="json")
        self.assertEqual(res.status_code, 201)
        review = Review.objects.get(body="Love it")
        self.assertFalse(review.is_approved)
        self.assertEqual(review.author_name, "Ama")
        listed = self.client.get("/api/reviews/?product=solis-espresso-tote").json()
        self.assertNotIn("Love it", [r["body"] for r in listed])
