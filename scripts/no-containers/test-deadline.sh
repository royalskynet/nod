#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
NC="$PWD/scripts/no-containers"
DATA_DIR="$NC/data-test-deadline"
export NOD_NO_CONTAINERS_PG_DATA="$DATA_DIR"
LOG="$NC/test-deadline-pg.log"
BOOT_LOG="$NC/test-deadline-boot.log"
LAUNCHER_PID=''
BOOT_PID=''
MY_PG_PID=''
PORT=4377

kill_tree() {
  local pid="$1" child
  for child in $(pgrep -P "$pid" 2>/dev/null); do kill_tree "$child"; done
  kill "$pid" 2>/dev/null || true
}

wait_for_postgres_exit() {
  local pid="$1" label="$2" i
  for i in $(seq 1 30); do
    if ! kill -0 "$pid" 2>/dev/null; then
      return 0
    fi
    echo "waiting for $label postgres to exit ($i/30)"
    sleep 1
  done
  echo "$label postgres pid $pid still running after stop" >&2
  return 1
}

stop_my_postgres() {
  local label="$1" failed=0 current_pid=''
  if [ -z "$MY_PG_PID" ]; then
    return 0
  fi
  case "$MY_PG_PID" in
    *[!0-9]*|0|1) echo "$label refusing to signal invalid pid $MY_PG_PID" >&2; return 1 ;;
  esac
  if kill -0 "$MY_PG_PID" 2>/dev/null && ! ps -p "$MY_PG_PID" -o comm= 2>/dev/null | grep -q postgres; then
    echo "$label pid $MY_PG_PID is not a postgres process; not signalling" >&2
    return 0
  fi
  if [ -f "$DATA_DIR/postmaster.pid" ]; then
    current_pid="$(sed -n '1p' "$DATA_DIR/postmaster.pid")"
  fi
  if [ -z "$current_pid" ] || [ "$current_pid" = "$MY_PG_PID" ]; then
    if node "$NC/pg.mjs" stop; then
      :
    else
      echo "$label pg.mjs stop failed" >&2
      failed=1
    fi
  else
    echo "$label postgres pid file belongs to pid $current_pid, not $MY_PG_PID; skipping pg.mjs stop" >&2
  fi
  if kill -0 "$MY_PG_PID" 2>/dev/null; then
    if ! kill -INT "$MY_PG_PID" 2>/dev/null; then
      if kill -0 "$MY_PG_PID" 2>/dev/null; then
        echo "$label postgres pid $MY_PG_PID refused SIGINT" >&2
        failed=1
      fi
    fi
    if wait_for_postgres_exit "$MY_PG_PID" "$label"; then
      :
    else
      failed=1
    fi
  fi
  [ "$failed" = 0 ]
}

cleanup() {
  local failed=0
  if [ -n "$BOOT_PID" ]; then
    kill_tree "$BOOT_PID"
    wait "$BOOT_PID" 2>/dev/null || true
  fi
  if [ -n "$LAUNCHER_PID" ]; then
    kill "$LAUNCHER_PID" 2>/dev/null || true
    wait "$LAUNCHER_PID" 2>/dev/null || true
  fi
  if stop_my_postgres test; then
    :
  else
    failed=1
  fi
  if [ "$failed" = 1 ]; then
    exit 1
  fi
}
trap cleanup EXIT

if [ -f "$DATA_DIR/postmaster.pid" ]; then
  existing_pid="$(sed -n '1p' "$DATA_DIR/postmaster.pid")"
  case "$existing_pid" in
    ''|*[!0-9]*)
      :
      ;;
    *)
      if kill -0 "$existing_pid" 2>/dev/null; then
        echo 'stale postmaster.pid with live pid' >&2
        exit 1
      fi
      ;;
  esac
fi

: >"$LOG"
node "$NC/pg.mjs" >"$LOG" 2>&1 &
LAUNCHER_PID=$!

line=''
for i in $(seq 1 60); do
  if [ -z "$MY_PG_PID" ] && [ -f "$DATA_DIR/postmaster.pid" ]; then
    pid_candidate="$(sed -n '1p' "$DATA_DIR/postmaster.pid")"
    case "$pid_candidate" in
      ''|*[!0-9]*|0|1) ;;
      *) MY_PG_PID="$pid_candidate" ;;
    esac
  fi
  line="$(grep '^DATABASE_URL=' "$LOG" | tail -1 || true)"
  if [ -n "$line" ]; then break; fi
  if ! kill -0 "$LAUNCHER_PID" 2>/dev/null; then
    echo 'prewarm postgres launcher exited before reporting DATABASE_URL' >&2
    tail -30 "$LOG" >&2
    exit 1
  fi
  echo "waiting for prewarm postgres ($i/60)"
  sleep 1
done
if [ -z "$line" ]; then
  echo 'prewarm postgres did not report a DATABASE_URL within 60 seconds' >&2
  tail -30 "$LOG" >&2
  exit 1
fi
if [ ! -f "$DATA_DIR/postmaster.pid" ]; then
  echo 'prewarm postgres postmaster.pid is missing' >&2
  exit 1
fi
MY_PG_PID="$(sed -n '1p' "$DATA_DIR/postmaster.pid")"
case "$MY_PG_PID" in
  ''|*[!0-9]*)
    echo "prewarm postgres postmaster.pid is invalid: $MY_PG_PID" >&2
    exit 1
    ;;
esac
if ! kill -0 "$MY_PG_PID" 2>/dev/null; then
  echo "prewarm postgres is not running at pid $MY_PG_PID" >&2
  exit 1
fi
echo "prewarm postgres up pid=$MY_PG_PID"
if stop_my_postgres prewarm; then
  :
else
  exit 1
fi
kill "$LAUNCHER_PID" 2>/dev/null || true
wait "$LAUNCHER_PID" 2>/dev/null || true
LAUNCHER_PID=''
MY_PG_PID=''
for i in $(seq 1 30); do
  if ! nc -z 127.0.0.1 54329 >/dev/null 2>&1; then break; fi
  echo "waiting for prewarm postgres port to close ($i/30)"
  sleep 1
done
if nc -z 127.0.0.1 54329 >/dev/null 2>&1; then
  echo 'prewarm postgres still listening on 54329 after stop' >&2
  exit 1
fi
echo 'prewarm postgres stopped'

if nc -z 127.0.0.1 "$PORT" >/dev/null 2>&1; then
  echo "port $PORT already in use before the fake server starts" >&2
  exit 1
fi

start=$SECONDS
: >"$BOOT_LOG"
NOD_BOOT_CHECK_FAKE_SERVER=1 bash "$NC/boot-check.sh" >"$BOOT_LOG" 2>&1 &
BOOT_PID=$!

for i in $(seq 1 60); do
  if [ -z "$MY_PG_PID" ] && [ -f "$DATA_DIR/postmaster.pid" ]; then
    pid_candidate="$(sed -n '1p' "$DATA_DIR/postmaster.pid")"
    case "$pid_candidate" in
      ''|*[!0-9]*|0|1) ;;
      *) MY_PG_PID="$pid_candidate" ;;
    esac
  fi
  if [ -n "$MY_PG_PID" ] && grep -q '^postgres up:' "$BOOT_LOG" 2>/dev/null; then
    break
  fi
  if ! kill -0 "$BOOT_PID" 2>/dev/null; then break; fi
  echo "waiting for boot-check postgres pid ($i/60)"
  sleep 1
done
case "$MY_PG_PID" in
  ''|*[!0-9]*)
    echo 'boot-check postgres postmaster.pid was not readable while boot-check was running' >&2
    tail -30 "$BOOT_LOG" >&2
    exit 1
    ;;
esac
if ! kill -0 "$MY_PG_PID" 2>/dev/null; then
  echo "boot-check postgres pid $MY_PG_PID was not running while boot-check was running" >&2
  tail -30 "$BOOT_LOG" >&2
  exit 1
fi
echo "boot-check postgres up pid=$MY_PG_PID"

fake_listening=0
health_unresponsive=0
for i in $(seq 1 30); do
  if ! kill -0 "$BOOT_PID" 2>/dev/null; then break; fi
  if nc -z 127.0.0.1 "$PORT" >/dev/null 2>&1; then
    if [ "$fake_listening" = 0 ]; then
      echo 'fake server listening'
      fake_listening=1
    fi
    code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 2 "http://127.0.0.1:$PORT/api/health" || true)"
    if [ "$code" = 000 ]; then
      echo 'health unresponsive confirmed'
      health_unresponsive=1
      break
    fi
  fi
  echo "waiting for fake server ($i/30)"
  sleep 1
done

while kill -0 "$BOOT_PID" 2>/dev/null; do
  echo "waiting for boot-check to finish ($((SECONDS-start))s)"
  if [ "$((SECONDS-start))" -gt 110 ]; then
    echo "boot-check hung past 110s; killing it" >&2
    kill_tree "$BOOT_PID"
    wait "$BOOT_PID" 2>/dev/null || true
    BOOT_PID=''
    exit 1
  fi
  sleep 5
done
boot_status=0
if wait "$BOOT_PID"; then
  boot_status=0
else
  boot_status=$?
fi
BOOT_PID=''
elapsed=$((SECONDS-start))

if [ "$boot_status" -eq 0 ]; then
  echo 'boot-check unexpectedly succeeded with an unresponsive health endpoint' >&2
  tail -30 "$BOOT_LOG" >&2
  exit 1
fi
if [ "$fake_listening" = 0 ]; then
  echo 'fake server did not listen on the health port' >&2
  tail -30 "$BOOT_LOG" >&2
  exit 1
fi
if [ "$health_unresponsive" = 0 ]; then
  echo 'health endpoint responded before the deadline test could confirm it was unresponsive' >&2
  tail -30 "$BOOT_LOG" >&2
  exit 1
fi
if ! grep -q 'health check did not return 200 within 70 seconds' "$BOOT_LOG"; then
  echo 'boot-check failed for a reason other than the 70-second health deadline' >&2
  tail -30 "$BOOT_LOG" >&2
  exit 1
fi
if [ "$elapsed" -lt 65 ]; then
  echo "boot-check exited too early (${elapsed}s) to have waited the 70-second deadline" >&2
  exit 1
fi
if [ "$elapsed" -gt 92 ]; then
  echo "boot-check exceeded its 70-second wait deadline plus 22-second cleanup allowance: ${elapsed}s" >&2
  tail -30 "$BOOT_LOG" >&2
  exit 1
fi
if kill -0 "$MY_PG_PID" 2>/dev/null; then
  echo "boot-check postgres pid $MY_PG_PID still running after boot-check cleanup" >&2
  exit 1
fi
if nc -z 127.0.0.1 54329 >/dev/null 2>&1; then
  echo 'postgres still listening on 54329 after boot-check cleanup' >&2
  exit 1
fi
echo "boot-check failed as expected status=$boot_status elapsed=${elapsed}s postgres pid gone"
