#!/bin/sh
# Hourly jobs. Runs in its own container so the web server stays simple.
# release_unpaid_orders cancels card/MoMo orders never paid and puts their stock back
# (cash on delivery and pay-at-pickup orders are never touched).
INTERVAL="${SCHEDULER_INTERVAL_SECONDS:-3600}"
echo "Scheduler started: every ${INTERVAL}s"
while true; do
  python manage.py release_unpaid_orders || echo "release_unpaid_orders failed; will retry next run"
  sleep "$INTERVAL"
done
