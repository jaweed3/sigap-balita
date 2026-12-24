#!/usr/bin/env bash
# Smoke server CI (UNIDA-522): nyalakan server asli dengan DB temp,
# polling /health, lalu periksa header keamanan di /.
# Menangkap kegagalan boot/header yang tidak terlihat unit test
# (mis. dist belum ter-build, pipeline mapResponse kehilangan header).
#
# Pakai: bash scripts/smoke-server.sh   (butuh dist/client hasil build)
set -uo pipefail
cd "$(dirname "$0")/.." || exit 1

PORT="${SMOKE_PORT:-3100}"
BASE="http://127.0.0.1:${PORT}"
DB="$(mktemp /tmp/sigap-smoke.XXXXXX.db)"
LOG="$(mktemp /tmp/sigap-smoke.XXXXXX.log)"
FAIL=0

cleanup() {
  [ -n "${SERVER_PID:-}" ] && kill "$SERVER_PID" >/dev/null 2>&1 || true
  rm -f "$DB" "$DB-wal" "$DB-shm"
}
trap cleanup EXIT

DATABASE_PATH="$DB" PORT="$PORT" NODE_ENV=production \
  WHATSAPP_PROVIDER=simulated \
  bun src/server/index.ts >"$LOG" 2>&1 &
SERVER_PID=$!

health=""
for _ in $(seq 1 45); do
  health="$(curl -fsS "$BASE/health" 2>/dev/null || true)"
  case "$health" in
    *'"ok":true'*) break ;;
  esac
  if ! kill -0 "$SERVER_PID" 2>/dev/null; then
    echo "FAIL server mati sebelum /health menjawab" >&2
    cat "$LOG" >&2
    exit 1
  fi
  sleep 2
done
case "$health" in
  *'"ok":true'*) echo "PASS /health: $health" ;;
  *)
    echo "FAIL /health tidak ok dalam 90 detik: $health" >&2
    cat "$LOG" >&2
    exit 1
    ;;
esac

headers="$(curl -fsS -D - -o /dev/null "$BASE/" 2>/dev/null || true)"
check_header() {
  if printf '%s' "$headers" | grep -qi "^$1:.*$2"; then
    echo "PASS header $1"
  else
    echo "FAIL header $1 tidak cocok pola '$2'" >&2
    FAIL=1
  fi
}
check_header "content-security-policy" "default-src 'self'"
check_header "x-content-type-options" "nosniff"
check_header "x-frame-options" "DENY"
check_header "referrer-policy" "strict-origin-when-cross-origin"
check_header "permissions-policy" "camera=()"
# NODE_ENV=production di atas: HSTS wajib ikut.
check_header "strict-transport-security" "max-age=31536000"

if [ "$FAIL" -ne 0 ]; then
  echo "--- header / ---" >&2
  printf '%s\n' "$headers" >&2
  cat "$LOG" >&2
  exit 1
fi
echo "Smoke server OK"
