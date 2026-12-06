#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
NC="$PWD/scripts/no-containers"
DATA_DIR="$NC/data-test-owned"
export NOD_NO_CONTAINERS_PG_DATA="$DATA_DIR"
BOOT_CHECK="${BOOT_CHECK:-scripts/no-containers/boot-check.sh}"
LOG="$NC/test-owned-pg.log"
BOOT_LOG="$NC/test-owned-boot.log"
LAUNCHER_PID=''
MY_PG_PID=''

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
    echo 'test postgres launcher exited before reporting DATABASE_URL' >&2
    tail -30 "$LOG" >&2
    exit 1
  fi
  echo "waiting for test postgres ($i/60)"
  sleep 1
done
if [ -z "$line" ]; then
  echo 'test postgres did not report a DATABASE_URL within 60 seconds' >&2
  tail -30 "$LOG" >&2
  exit 1
fi
if [ ! -f "$DATA_DIR/postmaster.pid" ]; then
  echo 'test postgres postmaster.pid is missing' >&2
  exit 1
fi
MY_PG_PID="$(sed -n '1p' "$DATA_DIR/postmaster.pid")"
case "$MY_PG_PID" in
  ''|*[!0-9]*)
    echo "test postgres postmaster.pid is invalid: $MY_PG_PID" >&2
    exit 1
    ;;
esac
if ! kill -0 "$MY_PG_PID" 2>/dev/null; then
  echo "test postgres is not running at pid $MY_PG_PID" >&2
  exit 1
fi
echo "test postgres up pid=$MY_PG_PID"

bash "$BOOT_CHECK" >"$BOOT_LOG" 2>&1 &
BOOT_PID=$!
start=$SECONDS
while kill -0 "$BOOT_PID" 2>/dev/null; do
  echo "waiting for boot-check ($((SECONDS-start))s)"
  sleep 5
done
boot_status=0
if wait "$BOOT_PID"; then
  boot_status=0
else
  boot_status=$?
fi
if [ "$boot_status" -eq 0 ]; then
  echo 'boot-check unexpectedly succeeded while postgres was already running' >&2
  tail -30 "$BOOT_LOG" >&2
  exit 1
fi
echo "boot-check failed as expected status=$boot_status"
if [ ! -f "$DATA_DIR/postmaster.pid" ]; then
  echo 'pre-existing postgres postmaster.pid was removed by boot-check' >&2
  tail -30 "$BOOT_LOG" >&2
  exit 1
fi
CURRENT_POSTGRES_PID="$(sed -n '1p' "$DATA_DIR/postmaster.pid")"
if [ "$CURRENT_POSTGRES_PID" != "$MY_PG_PID" ] || ! kill -0 "$MY_PG_PID" 2>/dev/null; then
  echo 'pre-existing postgres was stopped by boot-check' >&2
  tail -30 "$BOOT_LOG" >&2
  exit 1
fi
echo 'pre-existing postgres still running'
