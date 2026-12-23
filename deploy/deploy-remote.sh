#!/usr/bin/env bash
set -euo pipefail

APP_DIR=/opt/oil
REPO_URL=https://github.com/wpyechao/oil.git
SERVICE=oil
APP_PORT=3002
HTTPS_PORT=8443
DOMAIN=oil.impyc.cn
CERT_CRT=/etc/nginx/certs/oil-impyc.crt
CERT_KEY=/etc/nginx/certs/oil-impyc.key

echo "== sync repo =="
if [ ! -d "$APP_DIR/.git" ]; then
  git clone "$REPO_URL" "$APP_DIR"
fi
cd "$APP_DIR"
git fetch origin main
git pull --ff-only origin main
echo "head=$(git rev-parse --short HEAD)"

echo "== npm ci =="
npm ci --no-audit --no-fund

echo "== build =="
rm -rf .next
npm run build

echo "== tls cert =="
if [ ! -s "$CERT_CRT" ] || [ ! -s "$CERT_KEY" ]; then
  /root/.acme.sh/acme.sh --issue --dns dns_ali -d "$DOMAIN" --keylength ec-256
  /root/.acme.sh/acme.sh --install-cert -d "$DOMAIN" --ecc \
    --key-file "$CERT_KEY" \
    --fullchain-file "$CERT_CRT" \
    --reloadcmd "systemctl reload nginx"
fi

echo "== systemd =="
install -m 644 "$APP_DIR/deploy/oil.service" /etc/systemd/system/oil.service
systemctl daemon-reload
systemctl enable "$SERVICE" >/dev/null

echo "== nginx =="
install -m 644 "$APP_DIR/deploy/nginx-oil.conf" /etc/nginx/conf.d/oil.conf
nginx -t
systemctl reload nginx

echo "== restart =="
systemctl restart "$SERVICE"

for i in $(seq 1 60); do
  APP_CODE="$(curl -sS -m 12 -o /dev/null -w '%{http_code}' "http://127.0.0.1:$APP_PORT/api/oil" 2>/dev/null || true)"
  HTTPS_CODE="$(curl -skS -m 12 -o /dev/null -w '%{http_code}' --resolve "$DOMAIN:$HTTPS_PORT:127.0.0.1" "https://$DOMAIN:$HTTPS_PORT/api/oil" 2>/dev/null || true)"
  if [ "$APP_CODE" = "200" ] && [ "$HTTPS_CODE" = "200" ]; then
    echo "health app=$APP_CODE https=$HTTPS_CODE"
    exit 0
  fi
  sleep 1
done

echo "health check failed app=$APP_CODE https=$HTTPS_CODE"
journalctl -u "$SERVICE" -n 80 --no-pager || true
exit 1
