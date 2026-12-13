# SamChael Ecommerce: Backend

Django REST API for the SamChael ladies fashion store. The Next.js frontend lives on the `main` branch.

## Setup

```bash
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
python manage.py migrate
python manage.py seed_catalog    # demo catalogue + WELCOME10 promo code
python manage.py createsuperuser
python manage.py runserver
```

API: http://localhost:8000/api/ · Admin: http://localhost:8000/admin/ · Tests: `python manage.py test`

To use it from the frontend, set `NEXT_PUBLIC_USE_MOCKS=false` in the frontend's `.env.local`.

## Apps

- `apps/products`: categories, products (images, options, filter attributes), filter groups, bundles, reviews
- `apps/orders`: orders, order items, promo codes, server-side pricing (`pricing.py`)
- `apps/users`: custom user (sign in by email), newsletter subscribers, session auth

## Endpoints

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/categories/` | |
| GET | `/api/products/` | `vertical`, `category`, `ordering` (`popularity`, `newest`, `price-asc`, `price-desc`), `page`, `page_size`, `slug`, `id`, `q`, `in_stock`, plus attribute filters by key, e.g. `?texture=body-wave&length=22` |
| GET | `/api/products/<slug>/` | |
| GET | `/api/filters/?vertical=wigs` | sidebar filter groups with product counts |
| GET | `/api/bundles/` | "Shop the Look" sets |
| GET/POST | `/api/reviews/` | `?product=<slug>`; posting needs sign-in and waits for approval in admin |
| GET | `/api/auth/csrf/` | sets the `csrftoken` cookie |
| POST | `/api/auth/register/`, `/api/auth/login/`, `/api/auth/logout/` | session cookie |
| GET | `/api/auth/me/` | |
| POST | `/api/newsletter/` | |
| POST | `/api/orders/quote/` | totals for a bag, no order created |
| POST | `/api/orders/promo/` | check a promo code |
| GET/POST | `/api/orders/` | list your orders (signed in) / place an order (guests allowed) |
| GET | `/api/orders/track/?reference=&email=` | guest order tracking |

Responses use camelCase keys to match the frontend types; request bodies use snake_case.

### Placing an order

```json
POST /api/orders/
{
  "email": "ama@example.com", "phone": "+233 20 000 0000",
  "first_name": "Ama", "last_name": "Mensah",
  "street": "1 Oxford St", "city": "Accra", "postal_code": "00233",
  "payment_method": "momo",
  "promo_code": "WELCOME10",
  "items": [{ "product_id": 1, "quantity": 1, "options": { "Length": "22\"" }, "bundle_id": null }]
}
```

Prices, bundle discounts, promo codes, shipping and tax are all recalculated here; the browser's totals are only a preview. Every product option must be chosen. A bundle discount applies only when every piece of the bundle is in the order with the same `bundle_id`. Stock is reduced when the order is placed.

## Security notes

- Auth uses Django sessions. The frontend calls `/api/auth/csrf/` and sends `X-CSRFToken` on every POST.
- Login, signup, orders, reviews, newsletter and tracking are rate-limited (see `THROTTLE_*` in `.env.example`).
- With `DJANGO_DEBUG=False`, cookies are marked secure; set a real `DJANGO_SECRET_KEY` and `DJANGO_ALLOWED_HOSTS`.

## Not built yet

- Payments: orders are created as `pending` / `unpaid`. Next step is a provider such as Paystack (cards and Mobile Money) with a webhook that marks orders paid.
- Order emails and password reset.
