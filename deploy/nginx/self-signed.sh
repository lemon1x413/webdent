#!/bin/sh
# Runs before nginx starts (the image runs /docker-entrypoint.d/*.sh). Until certbot has issued
# a real certificate, nginx starts with a self-signed one, so the HTTP challenge can be served.
set -e
dir=/etc/letsencrypt/live/$DOMAIN
if [ ! -f "$dir/fullchain.pem" ]; then
  mkdir -p "$dir"
  command -v openssl >/dev/null || apk add --no-cache openssl
  openssl req -x509 -nodes -newkey rsa:2048 -days 7 -subj "/CN=$DOMAIN" \
    -keyout "$dir/privkey.pem" -out "$dir/fullchain.pem"
fi
