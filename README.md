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
- `src/config/site.ts`: brand name, nav, footer, shipping threshold and tax rate (keep in step with the backend's `STORE` settings).

## Auth

Django session cookies. `src/lib/api.ts` fetches the CSRF cookie and sends `X-CSRFToken` on every POST, and the signed-in user is restored from `/api/auth/me/` on page load.

## Admin dashboard (`/admin`)

Staff sign in on the normal sign-in page and land on `/admin`. It needs the real API (`NEXT_PUBLIC_USE_MOCKS=false`).

- **Overview:** sales, orders, customers, stock alerts, sales chart and best sellers for a date range
- **Orders:** search and filter, order detail with status changes (pending → confirmed → processing → ready → shipped/ready for pickup → delivered/picked up, plus cancel, return, refund), history, internal notes, printable invoice
- **Products:** create and edit with variations, filter tags, images, pricing and visibility; bulk publish, archive, feature, move and delete
- **Categories:** subcategories, images, visibility and display order
- **Inventory:** stock levels, arrivals, damage, stock counts, the movement log and inventory value
- **Customers:** profiles, addresses, order history, activate or deactivate
- **Staff & Roles:** create staff (they get an email to set their password), roles, per-person access, password reset links
- **Activity Log:** every staff action and sign-in

Each role sees only its sections. The sidebar, pages and buttons follow the access the API reports at `/api/admin/me/`, and the API enforces the same rules.

Reusable admin pieces live in `src/components/admin/` (`DataTable`, `Pagination`, `FilterBar`, `DateRangeFilter`, `StatCard`, `Panel`, `Modal`, status badges, charts).

## Password reset

`/reset-password` asks for an email; the link in the email opens `/reset-password/<uid>/<token>` to set a new password. The backend sends the email (printed in the Django terminal during development).
