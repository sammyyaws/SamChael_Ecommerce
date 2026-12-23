#!/bin/sh
# Container start-up. Usage (the CMD): web | scheduler | <any command>
set -e

wait_for_db() {
  python - <<'PY'
import sys, time
import django
from django.db import connection
django.setup()
for attempt in range(60):
    try:
        connection.ensure_connection()
        sys.exit(0)
    except Exception as exc:  # database still starting
        print(f"Waiting for the database ({exc.__class__.__name__})...", flush=True)
        time.sleep(2)
print("Database never became available.", file=sys.stderr)
sys.exit(1)
PY
}

export DJANGO_SETTINGS_MODULE=config.settings

case "$1" in
  web)
    wait_for_db
    if [ "${RUN_MIGRATIONS:-true}" = "true" ]; then
      python manage.py migrate --noinput
    fi
    if [ "${SEED_DEMO_DATA:-false}" = "true" ]; then
      python manage.py seed_catalog
      python manage.py seed_content
    fi
    exec gunicorn config.wsgi:application \
      --bind "0.0.0.0:${PORT:-8000}" \
      --workers "${GUNICORN_WORKERS:-3}" \
      --timeout "${GUNICORN_TIMEOUT:-60}" \
      --forwarded-allow-ips "${FORWARDED_ALLOW_IPS:-*}" \
      --access-logfile - \
      --error-logfile -
    ;;
  scheduler)
    wait_for_db
    exec docker/scheduler.sh
    ;;
  *)
    exec "$@"
    ;;
esac
