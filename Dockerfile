# SamChael backend: Django + Gunicorn.
# Build:  docker build -t samchael-backend .
# Run:    docker compose up   (see docker-compose.yml and README "Docker")

FROM python:3.13-slim AS base
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

# ---- Build the Python packages once, in a throwaway stage ----
FROM base AS deps
RUN python -m venv /venv
ENV PATH="/venv/bin:$PATH"
COPY requirements.txt .
RUN pip install -r requirements.txt

# ---- Final image ----
FROM base AS runtime
ENV PATH="/venv/bin:$PATH" \
    DJANGO_DEBUG=False \
    MEDIA_ROOT=/data/media \
    PORT=8000

# Run as an unprivileged user; uploads go to /data/media (a volume).
RUN groupadd --system app && useradd --system --gid app --home /app app \
    && mkdir -p /app /data/media && chown -R app:app /app /data
WORKDIR /app

COPY --from=deps /venv /venv
COPY --chown=app:app . .

# Static files (Django admin) are collected at build time and served by WhiteNoise.
RUN DJANGO_SECRET_KEY=build-only python manage.py collectstatic --noinput \
    && chmod +x docker/entrypoint.sh docker/scheduler.sh

USER app
EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
    CMD python -c "import os,urllib.request; urllib.request.urlopen(f'http://127.0.0.1:{os.environ.get(\"PORT\",\"8000\")}/api/health/', timeout=4)"

ENTRYPOINT ["docker/entrypoint.sh"]
CMD ["web"]
