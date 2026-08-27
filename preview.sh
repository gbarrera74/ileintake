#!/bin/bash
# Starts the ILE preview: local dev server + public Cloudflare tunnel.
# Both run detached (nohup) so they survive terminal/session exit.
#
#   ./preview.sh start   — start both, print the public URL
#   ./preview.sh status  — show what's running + current URL
#   ./preview.sh stop    — stop both
#
# NOTE: SITE_URL is set to the tunnel URL on purpose. It flips the app out of
# "production" mode so robots.txt says Disallow and every page ships
# <meta name="robots" content="noindex, nofollow"> — that keeps this temporary
# preview from being indexed and competing with the real irishlifeexperience.com.

set -u
DIR="$(cd "$(dirname "$0")" && pwd)"
PORT=3001
TUNNEL_LOG=/tmp/ile-tunnel.log
DEV_LOG=/tmp/ile-dev.log
URL_FILE=/tmp/ile-preview-url.txt

start() {
  stop >/dev/null 2>&1
  sleep 1

  echo "→ starting Cloudflare tunnel…"
  rm -f "$TUNNEL_LOG"
  nohup cloudflared tunnel --url "http://localhost:$PORT" --no-autoupdate > "$TUNNEL_LOG" 2>&1 &

  URL=""
  for _ in $(seq 1 30); do
    URL=$(grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' "$TUNNEL_LOG" 2>/dev/null | head -1)
    [ -n "$URL" ] && break
    sleep 2
  done
  if [ -z "$URL" ]; then
    echo "✗ tunnel failed to produce a URL — see $TUNNEL_LOG"
    exit 1
  fi
  echo "$URL" > "$URL_FILE"

  echo "→ starting dev server on :$PORT (SITE_URL=$URL)…"
  cd "$DIR" || exit 1
  # A leftover production .next makes a fresh `next dev` 404 every route,
  # so always clear it before starting.
  rm -rf .next
  SITE_URL="$URL" PORT="$PORT" nohup npm run dev > "$DEV_LOG" 2>&1 &
  disown

  for _ in $(seq 1 30); do
    code=$(curl -s -o /dev/null -w "%{http_code}" "http://localhost:$PORT/" --max-time 5)
    [ "$code" = "200" ] && break
    sleep 3
  done

  echo
  echo "  Local:  http://localhost:$PORT"
  echo "  Public: $URL"
  echo
  echo "  (noindex is on — safe to share, won't be crawled)"
}

status() {
  pgrep -f "cloudflared tunnel" >/dev/null && echo "  tunnel: running" || echo "  tunnel: stopped"
  pgrep -f "next dev"          >/dev/null && echo "  dev:    running" || echo "  dev:    stopped"
  [ -f "$URL_FILE" ] && echo "  url:    $(cat "$URL_FILE")"
}

stop() {
  pkill -f "cloudflared tunnel" 2>/dev/null
  pkill -f "next dev" 2>/dev/null
  echo "  stopped"
}

case "${1:-start}" in
  start)  start ;;
  status) status ;;
  stop)   stop ;;
  *) echo "usage: ./preview.sh [start|status|stop]"; exit 1 ;;
esac
