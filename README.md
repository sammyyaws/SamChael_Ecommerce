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

## Staff and the admin dashboard

The first account: `python manage.py createsuperuser` (superusers are Super Admins in the dashboard). Sign in at the store's `/login` and go to `/admin`. Super Admins add other staff from **Staff & Roles**; new staff get an email with a link to set their password.

| Role | Can manage | Can view |
| --- | --- | --- |
| Super Admin | everything, including staff and permissions | |
| Store Manager | products, categories, orders, inventory, customers | overview |
| Order Manager | orders | overview, products, customers |
| Inventory Manager | inventory | overview, products, categories |
| Finance Manager | | overview, orders, customers |

A Super Admin can also give one person custom access per section. Roles live in `apps/users/roles.py`.

## Apps

- `apps/products`: categories, products (images, options, filter attributes), filter groups, bundles, reviews
- `apps/orders`: orders, order items, promo codes, server-side pricing (`pricing.py`)
- `apps/users`: custom user (sign in by email), staff roles, newsletter subscribers, session auth, password reset
- `apps/backoffice`: the admin dashboard API (`/api/admin/`) and the activity log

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
| POST | `/api/auth/password-reset/` | `{email}`; emails a reset link |
| POST | `/api/auth/password-reset/confirm/` | `{uid, token, password}` |
| POST | `/api/newsletter/` | |
| POST | `/api/orders/quote/` | totals for a bag, no order created |
| POST | `/api/orders/promo/` | check a promo code |
| GET/POST | `/api/orders/` | list your orders (signed in) / place an order (guests allowed) |
| GET | `/api/orders/track/?reference=&email=` | guest order tracking |

Admin endpoints live under `/api/admin/`: `me`, `roles`, `dashboard`, `products` (plus `bulk`, `images`), `categories`, `orders` (plus `status`), `inventory` (`summary`, `movements`, `adjust`), `customers`, `staff` (plus `send-reset`) and `activity`. They use snake_case both ways.

Store responses use camelCase keys to match the frontend types; request bodies use snake_case.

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

## Order statuses and stock

Pending → Confirmed → Processing → Ready for fulfilment → Shipped → Delivered (delivery), or → Ready for pickup → Picked up (pickup). Orders can be cancelled before they ship, returned after delivery, and refunded once paid. Placing an order takes the stock; cancelling puts it back, and returns put it back unless marked damaged. Every stock change is a `StockMovement`.

Once payments are live, run `python manage.py release_unpaid_orders --hours 24` on a schedule to cancel abandoned unpaid orders and free their stock.

## Not built yet

- Payments and refunds through a provider such as Paystack (cards and Mobile Money), with a webhook that marks orders paid.
- Delivery zones and fees, pickup locations and pickup codes, full promotions, review moderation in the dashboard, website content, report exports, notifications and store settings.
- Order confirmation emails.
