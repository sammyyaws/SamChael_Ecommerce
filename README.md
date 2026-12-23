# SamChael Ecommerce: Backend

Django REST API for the SamChael ladies fashion store. The Next.js frontend lives on the `main` branch.

## Setup

```bash
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
python manage.py migrate
python manage.py seed_catalog    # demo catalogue, delivery zones, a pickup point, WELCOME10 promo code
python manage.py seed_content    # starting text for About, Delivery, Returns, Sizing, Privacy, Terms + homepage hero
python manage.py createsuperuser
python manage.py runserver
```

API: http://localhost:8000/api/ · Django admin: http://localhost:8000/admin/ · Tests: `python manage.py test`

CI (`.github/workflows/backend.yml`) runs the checks, a missing-migrations check and the tests on SQLite and PostgreSQL for every push to `backend`.

To use it from the frontend, set `NEXT_PUBLIC_USE_MOCKS=false` in the frontend's `.env.local`.

## Staff and the admin dashboard

The first account: `python manage.py createsuperuser` (superusers are Super Admins in the dashboard). Sign in at the store's `/login` and go to `/admin`. Super Admins add other staff from **Staff & Roles**; new staff get an email with a link to set their password.

| Role | Can manage | Can view |
| --- | --- | --- |
| Super Admin | everything, including staff, permissions and store settings | |
| Store Manager | orders, delivery, products, categories, inventory, customers, support, promotions, reviews, website content | overview, payments, reports |
| Order Manager | orders, delivery & pickup, support | overview, products, customers |
| Inventory Manager | inventory | overview, products, categories, reports |
| Finance Manager | payments (record cash, refunds) | overview, orders, customers, reports |

A Super Admin can also give one person custom access per section. Roles live in `apps/users/roles.py`.

## Apps

- `apps/products`: categories, products (images, options, filter attributes), filter groups, bundles, reviews
- `apps/orders`: orders, order items, promo codes, server-side pricing (`pricing.py`)
- `apps/users`: custom user (sign in by email), staff roles, newsletter subscribers, session auth, password reset
- `apps/payments`: Paystack (card + Mobile Money): start a payment, verify, webhook, refunds; cash and bank payments recorded by staff
- `apps/store`: store settings (one row, edited in the dashboard), delivery zones, pickup locations, riders
- `apps/notifications`: dashboard alerts, staff alert emails, customer order emails, subscriber emails, SMS (pluggable)
- `apps/content`: homepage hero and banners, announcement bar, markdown pages, FAQs
- `apps/support`: support requests from the Contact page and the replies
- `apps/backoffice`: the admin dashboard API (`/api/admin/`), reports and exports, and the activity log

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
| POST | `/api/orders/<reference>/pay/` | start (or retry) a Paystack payment; returns `authorizationUrl` |
| GET | `/api/payments/verify/?reference=` | called by the checkout return page |
| POST | `/api/payments/paystack/webhook/` | Paystack calls this; signature checked |
| GET | `/api/store/` | public store settings: currency, tax, payment options, delivery zones, pickup points |
| GET | `/api/content/home/`, `/api/content/pages/<slug>/`, `/api/content/faqs/` | website content |
| POST | `/api/support/` | Contact page form |
| GET | `/api/reviews/summary/?product=<slug>` | rating breakdown |
| GET | `/api/newsletter/unsubscribe/?token=` | link in every subscriber email |

Admin endpoints live under `/api/admin/`: `me`, `roles`, `dashboard`, `settings`, `products` (plus `bulk`, `images`), `categories`, `orders` (plus `status`, `delivery`, `delivery/failed`, `record-payment`, `refund`), `inventory` (`summary`, `movements`, `adjust`), `customers`, `riders`, `delivery-zones`, `pickup-locations`, `pickups` (`lookup`, `<ref>/collect`), `payments` (plus `summary`, `verify`), `notifications` (`read`, `read-all`), `campaigns`, `promo-codes`, `broadcasts`, `reviews` (plus `reply`, `stats`), `announcements`, `banners`, `pages`, `faqs`, `support` (plus `reply`), `reports/<kind>/?from=&to=&export=csv|xlsx|pdf`, `staff` (plus `send-reset`) and `activity`. They use snake_case both ways.

Store responses use camelCase keys to match the frontend types; request bodies use snake_case.

### Placing an order

```json
POST /api/orders/
{
  "email": "ama@example.com", "phone": "+233 20 000 0000",
  "first_name": "Ama", "last_name": "Mensah",
  "street": "1 Oxford St", "city": "Accra", "postal_code": "00233",
  "fulfilment_method": "delivery", "delivery_zone": 1,
  "payment_method": "momo",
  "promo_code": "WELCOME10",
  "items": [{ "product_id": 1, "quantity": 1, "options": { "Length": "22\"" }, "bundle_id": null }]
}
```

For pickup send `"fulfilment_method": "pickup", "pickup_location": 1` instead (no address needed). Payment methods: `card`, `momo` (both through Paystack), `cash_delivery`, `cash_pickup`. For Paystack methods the response includes `payment.authorizationUrl`; send the customer there.

Prices, bundle discounts, promo codes, delivery fees and tax are all recalculated here; the browser's totals are only a preview. Every product option must be chosen. A bundle discount applies only when every piece of the bundle is in the order with the same `bundle_id`. Stock is reduced when the order is placed.

## Security notes

- Auth uses Django sessions. The frontend calls `/api/auth/csrf/` and sends `X-CSRFToken` on every POST.
- Login, signup, orders, reviews, newsletter and tracking are rate-limited (see `THROTTLE_*` in `.env.example`).
- With `DJANGO_DEBUG=False`, cookies are marked secure; set a real `DJANGO_SECRET_KEY` and `DJANGO_ALLOWED_HOSTS`.

## Order statuses and stock

Pending → Confirmed → Processing → Ready for fulfilment → Shipped → Delivered (delivery), or → Ready for pickup → Picked up (pickup). Orders can be cancelled before they ship, returned after delivery, and refunded once paid. Placing an order takes the stock; cancelling puts it back, and returns put it back unless marked damaged. Every stock change is a `StockMovement`.

Once payments are live, run `python manage.py release_unpaid_orders --hours 24` on a schedule to cancel abandoned unpaid orders and free their stock.

## Docker

The `Dockerfile` builds the API image (Python 3.13, Gunicorn, static files served by WhiteNoise, runs as a non-root user). `docker-compose.yml` runs the whole backend:

| Service | What it does |
| --- | --- |
| `web` | the API on port 8000; runs migrations on start |
| `db` | PostgreSQL 16 (data kept in the `pgdata` volume) |
| `redis` | shared cache, so dashboard settings and rate limits are the same across server processes |
| `scheduler` | runs `release_unpaid_orders` every hour |

```bash
cp .env.docker.example .env.docker      # set DJANGO_SECRET_KEY, DB_PASSWORD, hosts, Paystack, email
docker compose --env-file .env.docker up -d --build
docker compose --env-file .env.docker exec web python manage.py createsuperuser
```

API: http://localhost:8000/api/ · Django admin: http://localhost:8000/admin/. For a first try, set `SEED_DEMO_DATA=true` to load the demo catalogue and page drafts, and `SECURE_COOKIES=False` so sign-in works on plain `http://localhost`.

- **Uploads** (product and banner images) are stored in the `media` volume and served by the API (`SERVE_MEDIA=true`). Back that volume up along with the database.
- **Backups:** `docker compose --env-file .env.docker exec db pg_dump -U samchael samchael > backup.sql`
- **Logs:** `docker compose --env-file .env.docker logs -f web`. With the console email backend, emails appear here.
- **Behind HTTPS** (a reverse proxy or your host's load balancer in front): keep `SECURE_COOKIES=True`, then set `SECURE_SSL_REDIRECT=True` and `SECURE_HSTS_SECONDS=31536000` once everything works over HTTPS.
- `GUNICORN_WORKERS` (default 3) sets how many requests are handled at once; about 2 × CPU cores + 1.
- To run only the image elsewhere (Render, Railway, Fly.io, a VPS): `docker build -t samchael-backend .`, then supply the same environment variables plus `DB_ENGINE=postgres`, the `DB_*` values and `REDIS_URL`. Run the scheduler as a second process with the command `scheduler`.

CI builds the image and starts the full stack on every push, then checks the API, the admin's static files and the scheduler.

## Payments (Paystack)

1. Create a Paystack account and copy the keys into `.env`: `PAYSTACK_SECRET_KEY`, `PAYSTACK_PUBLIC_KEY`.
2. In the Paystack dashboard set the webhook URL to `<API_PUBLIC_URL>/payments/paystack/webhook/`.
3. The store currency (dashboard **Store Settings**) must be one your Paystack account accepts, and match the frontend's `NEXT_PUBLIC_CURRENCY`.

Customers are sent to Paystack's page and come back to `/checkout/complete`, which verifies the payment. The webhook marks orders paid even if the customer closes the page. Refunds from the dashboard go back through Paystack for card and MoMo orders. Without keys, card and MoMo checkout show a clear error and offline methods still work.

Unpaid card/MoMo orders hold stock. `python manage.py release_unpaid_orders` (run hourly by the Docker `scheduler` service; schedule it yourself elsewhere); it cancels orders left unpaid longer than **Store Settings → Release unpaid online orders after** and puts the stock back.

## Before going live

- Replace the demo delivery zones and the "SamChael Studio (demo)" pickup point (dashboard **Delivery & Pickup**).
- Rewrite the starting text on the policy pages; each starts with "_Starting draft_" (dashboard **Website Content → Pages**).
- Set real email settings (`EMAIL_*`) so order, password and support emails reach people.
- SMS: `SMS_BACKEND` only logs messages for now. Add a class with `send(phone, message, sender)` for your provider (e.g. Hubtel, Arkesel) and point `SMS_BACKEND` at it.
- Set `DJANGO_DEBUG=False`, a real `DJANGO_SECRET_KEY`, `DJANGO_ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS`, `FRONTEND_URL` and `API_PUBLIC_URL`, and use PostgreSQL (`DB_ENGINE=postgres`). The Docker setup does the database, Redis and the hourly job for you.
