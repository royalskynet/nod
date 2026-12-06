#!/usr/bin/env bash
if grep -Eq 'copyFileSync|chmodSync|ps-no-setuid|/bin/ps' scripts/no-containers/pg.mjs; then echo "pg.mjs still copies /bin/ps"; exit 1; fi
grep -q 'stale postmaster.pid with live pid' scripts/no-containers/test-owned.sh || { echo "test-owned lacks stale pid guard"; exit 1; }
grep -q 'stale postmaster.pid with live pid' scripts/no-containers/test-deadline.sh || { echo "test-deadline lacks stale pid guard"; exit 1; }
grep -q 'MY_PG_PID' scripts/no-containers/test-owned.sh || { echo "test-owned lacks own-pid tracking"; exit 1; }
grep -q 'MY_PG_PID' scripts/no-containers/test-deadline.sh || { echo "test-deadline lacks own-pid tracking"; exit 1; }
grep -q 'comm=' scripts/no-containers/pg.mjs || { echo "pg.mjs stop lacks comm check"; exit 1; }
grep -q 'kill -0' scripts/no-containers/test-deadline.sh && grep -q 'postmaster.pid' scripts/no-containers/test-deadline.sh || { echo "test-deadline lacks pid-gone assertion"; exit 1; }
test -s task/notes.md || { echo "task/notes.md missing"; exit 1; }
set -eu
cd "$(dirname "$0")/.."
test -f tests/no-containers.test.ts
pnpm exec tsx --test tests/no-containers.test.ts
pnpm run typecheck
test -f docs/src/content/docs/deploy/no-containers.md
test -z "$(git diff --name-only | grep -E '^(package.json|pnpm-lock.yaml)$' || true)"
test -f scripts/no-containers/boot-check.sh
doc=docs/src/content/docs/deploy/no-containers.md
if grep -q '^cd scripts/no-containers' "$doc"; then echo "doc: cd leaves shell in subdir"; exit 1; fi
bc=scripts/no-containers/boot-check.sh
if grep 'curl' "$bc" | grep 'api/health' | grep -v -- '--max-time' | grep -q .; then echo "curl health without --max-time"; exit 1; fi
awk '/pg\.mjs" stop/ { if ($0 !~ /PG_PID/ && prev !~ /PG_PID/) bad=1 } { prev=$0 } END { exit bad }' "$bc" || { echo "pg stop not guarded by PG_PID"; exit 1; }
grep -q 'deadline' scripts/no-containers/boot-check.sh || { echo "verify: missing -> 'deadline' scripts/no-containers/boot-check.sh"; exit 1; }
grep -q 'SECONDS' scripts/no-containers/boot-check.sh || { echo "verify: missing -> 'SECONDS' scripts/no-containers/boot-check.sh"; exit 1; }
grep -q 'PG_OWNED' scripts/no-containers/boot-check.sh || { echo "verify: missing -> 'PG_OWNED' scripts/no-containers/boot-check.sh"; exit 1; }
awk '/pg\.mjs" stop/ { if ($0 !~ /PG_OWNED/ && prev !~ /PG_OWNED/) bad=1 } { prev=$0 } END { exit bad }' scripts/no-containers/boot-check.sh
test -f scripts/no-containers/test-owned.sh
test -f scripts/no-containers/test-deadline.sh
if grep -q 'gt 120' scripts/no-containers/test-deadline.sh; then echo "deadline budget still 120"; exit 1; fi
grep -q 'gt 92' scripts/no-containers/test-deadline.sh || { echo "verify: missing -> 'gt 92' scripts/no-containers/test-deadline.sh"; exit 1; }
grep -q 'fake server listening' scripts/no-containers/test-deadline.sh || { echo "verify: missing -> 'fake server listening' scripts/no-containers/test-deadline.sh"; exit 1; }
grep -q 'health unresponsive confirmed' scripts/no-containers/test-deadline.sh || { echo "verify: missing -> 'health unresponsive confirmed' scripts/no-containers/test-deadline.sh"; exit 1; }
grep -q 'NOD_NO_CONTAINERS_PG_DATA' scripts/no-containers/test-deadline.sh || { echo "verify: missing -> 'NOD_NO_CONTAINERS_PG_DATA' scripts/no-containers/test-deadline.sh"; exit 1; }
grep -q 'NOD_NO_CONTAINERS_PG_DATA' scripts/no-containers/test-owned.sh || { echo "verify: missing -> 'NOD_NO_CONTAINERS_PG_DATA' scripts/no-containers/test-owned.sh"; exit 1; }
grep -q 'BOOT_CHECK' scripts/no-containers/test-owned.sh || { echo "verify: missing -> 'BOOT_CHECK' scripts/no-containers/test-owned.sh"; exit 1; }
grep -q "BOOT_HEALTH_TIMEOUT_SECONDS:-70" scripts/no-containers/boot-check.sh || { echo "verify: missing -> BOOT_HEALTH_TIMEOUT_SECONDS:-70 in boot-check.sh (step 2)"; exit 1; }
# 第 2 輪第一審退回項（針對性斷言）
for t in test-owned test-deadline; do
  f=scripts/no-containers/$t.sh
  n1=$(grep -n -E 'MY_PG_PID="?\$' "$f" | head -1 | cut -d: -f1)
  n2=$(grep -n -F "^DATABASE_URL=" "$f" | head -1 | cut -d: -f1)
  [ -n "$n1" ] && [ -n "$n2" ] || { echo "$t: cannot find PID capture or DATABASE_URL wait"; exit 1; }
  [ "$n1" -lt "$n2" ] || { echo "$t: PID is recorded after waiting for DATABASE_URL (line $n1 >= $n2)"; exit 1; }
done
grep -n -E 'seq 1 10\)' scripts/no-containers/boot-check.sh >/dev/null || { echo "boot-check cleanup http loop is not 10 iterations"; exit 1; }
if grep -E 'curl.*api/health' scripts/no-containers/boot-check.sh | sed -n 1p | grep -vq -- '--max-time 0\.5'; then echo "boot-check cleanup curl is not --max-time 0.5"; exit 1; fi
grep -q "pg.createDatabase('nod')" scripts/no-containers/pg.mjs || { echo "pg.mjs create-database implementation was rewritten"; exit 1; }
pnpm exec oxlint scripts/no-containers || { echo "oxlint fails in scripts/no-containers"; exit 1; }
grep -q "NOD_NO_CONTAINERS_PG_DATA" scripts/no-containers/pg.mjs || { echo "verify: pg.mjs must read NOD_NO_CONTAINERS_PG_DATA for dataDir (tests use a private data dir)"; exit 1; }
mut=scripts/no-containers/mutant-boot-check.sh
cp scripts/no-containers/boot-check.sh "$mut"
sed -i '' 's/\[ "\$PG_OWNED" = 1 \]/true/' "$mut"
if cmp -s scripts/no-containers/boot-check.sh "$mut"; then rm -f "$mut"; echo "mutation was a no-op"; exit 1; fi
if grep -q 'lsof' scripts/no-containers/pg.mjs; then echo "pg.mjs still has lsof fallback"; exit 1; fi
grep -q 'waiting for postgres to exit' scripts/no-containers/pg.mjs || { echo "pg.mjs stop prints no progress"; exit 1; }
if grep -Eq 'pg\.mjs" stop >/dev/null' scripts/no-containers/test-owned.sh scripts/no-containers/test-deadline.sh; then echo "tests still discard stop output"; exit 1; fi
if ! ps -p $$ -o comm= >/dev/null 2>&1 || [ "${VERIFY_STATIC:-}" = 1 ]; then rm -f "$mut"; echo "behavioural: skipped (ps unavailable or VERIFY_STATIC=1)"; exit 0; fi
mut_out="$(BOOT_CHECK="$mut" bash scripts/no-containers/test-owned.sh 2>&1)" && { rm -f "$mut"; echo "test-owned did not detect removed PG_OWNED guard"; exit 1; }
printf '%s\n' "$mut_out" | grep -q 'removed by boot-check' || { rm -f "$mut"; echo "mutation not caught by the ownership assertion"; exit 1; }
rm -f "$mut"
bash scripts/no-containers/test-owned.sh
bash scripts/no-containers/test-deadline.sh
bash scripts/no-containers/boot-check.sh
echo "behavioural: ran"
