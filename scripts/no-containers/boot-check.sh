#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
NC="$PWD/scripts/no-containers"
PG_LOG="$NC/pg.log"
SRV_LOG="$NC/server.log"
PORT=4377
PG_TIMEOUT_SECONDS="${BOOT_PG_TIMEOUT_SECONDS:-60}"
HEALTH_TIMEOUT_SECONDS="${BOOT_HEALTH_TIMEOUT_SECONDS:-70}"
PG_DATA_DIR="${NOD_NO_CONTAINERS_PG_DATA:-$NC/data}"
PG_PID=''
PG_OWNED=0
PG_PREEXISTING=0
SRV_PID=''

kill_tree() {
  local pid="$1" child
  for child in $(pgrep -P "$pid" 2>/dev/null); do kill_tree "$child"; done
  kill "$pid" 2>/dev/null || true
}

cleanup() {
  if [ -n "$SRV_PID" ]; then
    kill_tree "$SRV_PID"
    wait "$SRV_PID" 2>/dev/null || true
    for _ in $(seq 1 10); do
      curl -s -o /dev/null --max-time 0.5 "http://127.0.0.1:$PORT/api/health" || break
      sleep 0.5
    done
  fi
  if [ -n "$PG_PID" ]; then
    if [ "$PG_OWNED" = 1 ]; then node "$NC/pg.mjs" stop >/dev/null 2>&1 || true; fi
    kill_tree "$PG_PID"
  fi
}
trap cleanup EXIT

if [ -f "$PG_DATA_DIR/postmaster.pid" ]; then
  existing_pid="$(sed -n '1p' "$PG_DATA_DIR/postmaster.pid" | tr -d '[:space:]')"
  if [[ "$existing_pid" =~ ^[0-9]+$ ]] && kill -0 "$existing_pid" 2>/dev/null && ps -p "$existing_pid" -o comm= 2>/dev/null | grep -q postgres; then
    PG_PREEXISTING=1
  fi
fi

: >"$PG_LOG"
node "$NC/pg.mjs" >"$PG_LOG" 2>&1 &
PG_PID=$!

DATABASE_URL=''
for i in $(seq 1 "$PG_TIMEOUT_SECONDS"); do
  line="$(grep '^DATABASE_URL=' "$PG_LOG" | tail -1 || true)"
  if [ -n "$line" ]; then
    DATABASE_URL="${line#DATABASE_URL=}"
    break
  fi
  if ! kill -0 "$PG_PID" 2>/dev/null; then
    echo 'postgres launcher exited before reporting DATABASE_URL' >&2
    tail -30 "$PG_LOG" >&2
    exit 1
  fi
  echo "waiting for postgres ($i/$PG_TIMEOUT_SECONDS)"
  sleep 1
done
if [ -z "$DATABASE_URL" ]; then
  echo "postgres did not report a DATABASE_URL within $PG_TIMEOUT_SECONDS seconds" >&2
  tail -30 "$PG_LOG" >&2
  exit 1
fi
if [ "$PG_PREEXISTING" = 0 ]; then PG_OWNED=1; fi
echo "postgres up: $DATABASE_URL"

TOKEN="$(openssl rand -hex 32)"
: >"$SRV_LOG"
if [ "${NOD_BOOT_CHECK_FAKE_SERVER:-0}" = 1 ]; then
  PORT="$PORT" node -e 'require("net").createServer(() => {}).listen(Number(process.env.PORT), "127.0.0.1")' >"$SRV_LOG" 2>&1 &
else
  NOD_NO_CONTAINERS=1 \
  DATABASE_URL="$DATABASE_URL" \
  PORT="$PORT" \
  NOD_AUTH_TOKEN="$TOKEN" \
  NOD_DATA_ROOT="$NC/nod-data" \
  pnpm exec tsx src/server/index.ts >"$SRV_LOG" 2>&1 &
fi
SRV_PID=$!

deadline=$((SECONDS+HEALTH_TIMEOUT_SECONDS))
while [ "$SECONDS" -lt "$deadline" ]; do
  code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 2 -H "Authorization: Bearer $TOKEN" "http://127.0.0.1:$PORT/api/health" || true)"
  if [ "$code" = 200 ]; then
    echo 'health returned 200'
    exit 0
  fi
  if ! kill -0 "$SRV_PID" 2>/dev/null; then
    echo 'nod server exited before health returned 200' >&2
    tail -30 "$SRV_LOG" >&2
    exit 1
  fi
  echo "waiting for health last=$code"
  sleep 1
done
echo "health check did not return 200 within $HEALTH_TIMEOUT_SECONDS seconds" >&2
tail -30 "$SRV_LOG" >&2
exit 1
