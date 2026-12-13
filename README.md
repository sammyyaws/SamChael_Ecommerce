# SamChael Ecommerce

E-commerce platform for a ladies fashion brand.

- `main` branch: Next.js frontend (this branch)
- `backend` branch: Django REST backend

## Frontend setup

```bash
cp .env.example .env.local
npm install
npm run dev
```

Opens at http://localhost:3000. The API base URL comes from `NEXT_PUBLIC_API_URL` (default `http://localhost:8000/api`).

## Structure

- `src/app` routes and layouts
- `src/components` shared UI
- `src/lib` helpers (API client)
- `src/types` shared TypeScript types
