#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../../backend"
export FRONTEND_URL=http://127.0.0.1:3011
export APP_ENV=testing APP_DEBUG=false CACHE_STORE=array SESSION_DRIVER=file QUEUE_CONNECTION=sync OTP_CHANNELS=log OTP_EXPOSE_CODE=true
export APP_CONFIG_CACHE="/tmp/recruitment-e2e-config-$$.php"
export DB_CONNECTION=sqlite DB_URL= ADMIN_PHONES= ADMIN_EMAILS=
export APP_KEY="base64:$(php -r 'echo base64_encode(random_bytes(32));')"
export DB_DATABASE="$(mktemp /tmp/recruitment-e2e-XXXXXX.sqlite)"
api_pid=""
cleanup() { if [ -n "$api_pid" ]; then kill "$api_pid" 2>/dev/null || true; fi; rm -f "$DB_DATABASE"; }
trap cleanup EXIT INT TERM
php -r 'if (!extension_loaded("pdo_sqlite")) { fwrite(STDERR, "Enable pdo_sqlite before running end-to-end tests.\n"); exit(1); }'
php artisan migrate --force --no-interaction --quiet
php artisan db:seed --class=EndToEndSeeder --force --no-interaction --quiet
php artisan serve --host=127.0.0.1 --port=8011 &
api_pid=$!
wait "$api_pid"
