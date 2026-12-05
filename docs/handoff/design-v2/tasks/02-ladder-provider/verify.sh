#!/usr/bin/env bash
set -e
. ${DESIGN_V2:-docs/handoff/design-v2}/lib/common.sh
cat > "$P/stub.sh" <<'SH'
#!/usr/bin/env bash
D="$(cd "$(dirname "$0")" && pwd)"
printf '%s\n' "$*" >> "$D/calls.log"
env > "$D/env.log"
if [ "$1" = "search" ]; then
  case "$4" in
    unavailable) exit 3 ;;
    nohits) exit 2 ;;
    slow) sleep 6; exit 0 ;;
    broken) exit 9 ;;
  esac
  printf 'First\thttps://example.com/a\nSecond\thttps://example.org/b\nBad\tftp://example.net/c\n'
  exit 0
fi
if [ "$1" = "read" ]; then
  rc=0
  for a in "$@"; do
    case "$a" in
      *blocked*) printf '%s\tBLOCKED:marker\tjina\t\ttried tinyfish=BLOCKED:marker\n' "$a"; rc=5 ;;
      http*) printf '%s\t200\tjina\tT\tB %s\n' "$a" "$a" ;;
    esac
  done
  exit $rc
fi
exit 9
SH
chmod +x "$P/stub.sh"
cat > "$P/probe.ts" <<'TS'
import assert from 'node:assert/strict';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const command = join(here, 'stub.sh');
const log = join(here, 'calls.log');
const calls = () => (existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').filter(Boolean) : []);
process.env.NOD_AUTH_TOKEN = 'synthetic-sentinel-token';
process.env.DATABASE_URL = 'synthetic-sentinel-database';
const { createLadderSearch, LadderUnavailable } = await import(
  '../../src/providers/ladder-search/index.ts'
);
const resolve = async (url: string) => {
  if (new URL(url).hostname === '127.0.0.1') throw new Error('Private network destinations are blocked.');
};
const ladder = createLadderSearch({ command, resolve });

assert.deepEqual(await ladder.search('synthetic query', 3), [
  { title: 'First', url: 'https://example.com/a' },
  { title: 'Second', url: 'https://example.org/b' },
]);
assert.equal(calls().at(-1), 'search --max 3 synthetic query');
assert.deepEqual(await ladder.search('nohits'), []);
assert.equal(calls().at(-1), 'search --max 5 nohits');
await assert.rejects(ladder.search('unavailable'), (error) => error instanceof LadderUnavailable);
await assert.rejects(ladder.search('broken'), (error) => !(error instanceof LadderUnavailable));
const before = calls().length;
await assert.rejects(ladder.search('  \n '));
assert.equal(calls().length, before, '空查詢不可啟動子行程');
await ladder.search('a\nb\u0000c   d');
assert.equal(calls().at(-1), 'search --max 5 a b c d');
await ladder.search('x'.repeat(1000), 99);
assert.equal(calls().at(-1), `search --max 10 ${'x'.repeat(300)}`);

const env = readFileSync(join(here, 'env.log'), 'utf8');
assert.equal(env.includes('synthetic-sentinel'), false, '伺服器機密變數不可進子行程');
assert.ok(env.includes('LADDER_NO_CDP=1'));
assert.ok(env.includes('CAMOFOX_URL=http://127.0.0.1:9'));

const rows = await ladder.read([
  'https://example.com/a',
  'http://127.0.0.1/x',
  '@/etc/passwd',
  'file:///etc/passwd',
  'https://user:pw@example.com/',
  '--from',
  'https://example.com/blocked',
]);
assert.equal(rows.length, 7);
assert.deepEqual(rows[0], {
  url: 'https://example.com/a',
  status: '200',
  rung: 'jina',
  title: 'T',
  body: 'B https://example.com/a',
});
for (const index of [1, 2, 3, 4, 5]) assert.equal(rows[index].status, 'REJECTED', `row ${index}`);
assert.equal(rows[6].status, 'BLOCKED:marker');
assert.equal(
  calls().at(-1),
  'read --max-chars 12000 https://example.com/a https://example.com/blocked',
);

const strict = createLadderSearch({ command });
const count = calls().length;
const guarded = await strict.read(['http://127.0.0.1/x', 'http://169.254.169.254/latest/meta-data']);
assert.deepEqual(guarded.map((row: { status: string }) => row.status), ['REJECTED', 'REJECTED']);
assert.equal(calls().length, count, '全部被拒時不可啟動子行程');

const many = await ladder.read(
  Array.from({ length: 7 }, (_, index) => `https://example.com/p${index}`),
);
assert.equal(many.filter((row: { status: string }) => row.status === '200').length, 5);
assert.equal(many.filter((row: { status: string }) => row.status === 'REJECTED').length, 2);

const fast = createLadderSearch({ command, resolve, timeoutMs: 300 });
const started = Date.now();
await assert.rejects(fast.search('slow'));
assert.ok(Date.now() - started < 3000, '逾時要在 3 秒內結束');

const browser = createLadderSearch({ command, resolve, localBrowser: true });
await browser.search('q');
assert.equal(readFileSync(join(here, 'env.log'), 'utf8').includes('CAMOFOX_URL=http://127.0.0.1:9'), false);
rmSync(log, { force: true });
console.log('probe 02 ok');
TS
probe probe.ts
pnpm exec tsx --test tests/host-web.test.ts
no_comments src/ports/web-research.ts src/providers/ladder-search/index.ts tests/host-web.test.ts
no_new_deps
static_checks
