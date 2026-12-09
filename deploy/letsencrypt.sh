#!/bin/sh
# Run on the server from the repository root.
#   sh deploy/letsencrypt.sh issue   — the first real certificate (replaces the self-signed one)
#   sh deploy/letsencrypt.sh renew   — renews it when due; put in cron daily
set -e
# Only the two values needed here; sourcing the file fails on MAIL_FROM=Name <address>.
DOMAIN=$(sed -n 's/^DOMAIN=//p' deploy/.env)
CERTBOT_EMAIL=$(sed -n 's/^CERTBOT_EMAIL=//p' deploy/.env)
compose="docker compose -f docker-compose.prod.yml --env-file deploy/.env"
case "$1" in
  issue)
    # certbot will not write over the self-signed files nginx started with.
    $compose run --rm --entrypoint rm certbot -rf "/etc/letsencrypt/live/$DOMAIN"
    $compose run --rm certbot certonly --webroot -w /var/www/certbot -d "$DOMAIN" \
      --email "$CERTBOT_EMAIL" --agree-tos --no-eff-email
    ;;
  renew)
    $compose run --rm certbot renew --webroot -w /var/www/certbot
    ;;
  *)
    echo "usage: sh deploy/letsencrypt.sh issue|renew" >&2
    exit 1
    ;;
esac
# nginx reads the certificate only at start or reload.
$compose exec nginx nginx -s reload
