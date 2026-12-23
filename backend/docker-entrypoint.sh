#!/usr/bin/env sh
set -eu

PORT="${PORT:-8080}"
sed -ri "s/Listen 80/Listen ${PORT}/" /etc/apache2/ports.conf
sed -ri "s/<VirtualHost \*:80>/<VirtualHost *:${PORT}>/" /etc/apache2/sites-available/000-default.conf

if [ -z "${APP_SECRET:-}" ]; then
  echo "[CampusAttend] WARNING: APP_SECRET env var is not set. Set a fixed 64-hex APP_SECRET in production!" >&2
fi

php /var/www/html/scripts/deploy_init.php || echo "[CampusAttend] WARNING: deploy_init did not finish cleanly; check DB env vars." >&2

exec apache2-foreground
