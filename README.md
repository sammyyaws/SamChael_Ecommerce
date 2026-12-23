# SamChael Ecommerce

E-commerce platform for a ladies fashion brand.

- `main` branch: Next.js frontend (this branch)
- `backend` branch: Django REST backend (setup in that branch's README)

## Frontend setup

```bash
cp .env.example .env.local
npm install
npm run dev
```

Opens at http://localhost:3000.

| Command | |
| --- | --- |
| `npm run dev` | development server |
| `npm run lint` | ESLint |
| `npm run typecheck` | route types + TypeScript |
| `npm test` | unit tests (Vitest): cart maths, form rules, formatting |
| `npm run build` | production build |

CI (`.github/workflows/frontend.yml`) runs lint, typecheck, tests and the build on every push to `main`.

### Mock data or the real API

- `NEXT_PUBLIC_USE_MOCKS=true` (default): runs on `src/data/mock.ts`, no backend needed.
- `NEXT_PUBLIC_USE_MOCKS=false`: calls the Django API at `NEXT_PUBLIC_API_URL` (default `http://localhost:8000/api`). Run the backend with `python manage.py seed_catalog` first for demo products and the `WELCOME10` promo code.

## Stack

Next.js (App Router) · TypeScript · Tailwind CSS · Redux Toolkit · TanStack React Query · Formik + Yup · react-icons

## Structure

- `src/app`: routes. `(shop)` pages share the store header and footer; `(auth)` and `checkout` have their own minimal headers.
- `src/components/ui`: base components (Button, Card, Badge, Price, Rating, Chip, SectionHeader, Skeleton, ...).
- `src/components/forms`: Formik-bound fields (`AppForm`, `TextField`, `SelectField`, `CheckboxField`, `RadioCardGroup`, `SubmitButton`, `FormStatus`). Pass a `name`; value, errors and touched state are wired up.
- `src/components/product`, `cart`, `catalog`, `layout`, `auth`: feature components.
- `src/components/sections`: page bodies composed from the above.
- `src/store`: Redux Toolkit (cart, wishlist, auth). The bag and wishlist are saved in the browser. Use `useAppSelector` from `@/store/hooks`; it avoids hydration mismatches.
- `src/services` + `src/hooks`: API calls and React Query hooks.
- `src/lib`: API client (CSRF handled for you), validation schemas, helpers.
- `src/config/site.ts`: brand name, nav and footer. Delivery fees, tax and payment options come from the API (`/api/store/`) and the server prices every order.

## Auth

Django session cookies. `src/lib/api.ts` fetches the CSRF cookie and sends `X-CSRFToken` on every POST, and the signed-in user is restored from `/api/auth/me/` on page load.

## Store pages

Home (hero, banners and the announcement bar come from the dashboard), collections, product pages with reviews, search, bag, checkout (delivery to a zone or store pickup; card or Mobile Money through Paystack, cash on delivery, pay at pickup), order tracking (`/track`), account, wishlist, Sizing Guide, Returns, FAQs, Contact, and editable pages at `/pages/<slug>` (About, Delivery & Pickup, Privacy, Terms).

SEO: `sitemap.xml`, `robots.txt`, page titles and descriptions, social sharing tags, and product structured data (price, stock, rating) for search results.

## Admin dashboard (`/admin`)

Staff sign in on the normal sign-in page and land on `/admin`. It needs the real API (`NEXT_PUBLIC_USE_MOCKS=false`).

- **Overview:** sales, orders, customers, stock alerts, sales chart and best sellers for a date range
- **Orders:** search and filter, status changes, history, notes, invoice; delivery details (rider, tracking, failed attempts), pickup code, payments, record cash, refunds
- **Delivery & Pickup:** what's going out and what's waiting, the pickup desk (check a customer's code and hand over), riders, delivery zones, pickup points
- **Payments:** every payment and refund, totals by method, and orders whose payment doesn't add up
- **Products, Categories, Inventory, Customers:** catalogue, stock and customer records
- **Support:** Contact page messages, email replies, internal notes, assignment
- **Promotions:** promo codes, campaigns, emails to subscribers
- **Reviews:** approve, hide, reply; ratings by product
- **Website Content:** homepage hero and banners, announcement bar, pages, FAQs
- **Reports:** sales, orders, products, inventory, customers, payments, delivery and refunds, downloadable as CSV, Excel or PDF
- **Staff & Roles**, **Activity Log**, **Store Settings** (contact details, currency and tax, checkout options, alerts)
- A notification bell in the top bar for new orders, payments, low stock and support messages

Each role sees only its sections. The sidebar, pages and buttons follow the access the API reports at `/api/admin/me/`, and the API enforces the same rules.

Reusable admin pieces live in `src/components/admin/` (`DataTable`, `Pagination`, `FilterBar`, `DateRangeFilter`, `AdminTabs`, `StatCard`, `Panel`, `Modal`, status badges, charts). `ResourceManager` builds a whole list + add/edit form + delete screen from a list of field definitions; riders, zones, promo codes, banners, pages and FAQs all use it.

## Password reset

`/reset-password` asks for an email; the link in the email opens `/reset-password/<uid>/<token>` to set a new password. The backend sends the email (printed in the Django terminal during development).
