#!/bin/sh
set -eu

: "${BACKEND_API_URL:=http://localhost:8000}"
: "${SITE_NAME:=VRC Queue Monitor}"
: "${USE_MOCK_API:=false}"
: "${REFRESH_INTERVAL:=60000}"
: "${DISPLAY_DAYS:=30}"
: "${DEFAULT_THEME:=light}"
: "${TIMEZONE:=Asia/Tokyo}"

envsubst '${BACKEND_API_URL}' \
  < /etc/nginx/templates/nginx.conf.template \
  > /etc/nginx/conf.d/default.conf

cat > /usr/share/nginx/html/config.js <<EOF
window.__CONFIG__ = {
  SITE_NAME: "${SITE_NAME}",
  USE_MOCK_API: "${USE_MOCK_API}",
  REFRESH_INTERVAL: "${REFRESH_INTERVAL}",
  DISPLAY_DAYS: "${DISPLAY_DAYS}",
  DEFAULT_THEME: "${DEFAULT_THEME}",
  TIMEZONE: "${TIMEZONE}"
};
EOF

exec nginx -g "daemon off;"
