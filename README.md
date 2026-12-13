# SamChael Ecommerce: Backend

Django REST backend for the SamChael ladies fashion store. The Next.js frontend lives on the `main` branch.

## Setup

```bash
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver
```

API runs at http://localhost:8000. Health check: `GET /api/health/`. Admin: `/admin/`.

## Structure

- `config/` project settings and root URLs
- `apps/users/` custom user model (email unique)
- `apps/products/` catalogue (to build)
- `apps/orders/` cart and orders (to build)

Uses SQLite by default; set `DB_ENGINE=postgres` and the `DB_*` vars in `.env` for PostgreSQL.
