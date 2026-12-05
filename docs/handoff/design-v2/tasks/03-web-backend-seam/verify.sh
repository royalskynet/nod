#!/usr/bin/env bash
set -e
. ${DESIGN_V2:-docs/handoff/design-v2}/lib/common.sh
cat > "$P/probe.ts" <<'TS'
import assert from 'node:assert/strict';
const { webBackendResult } = await import('../../src/providers/pi/web-backend.ts');
let calls: unknown[][] = [];
const backend = {
  search: async (query: string, max?: number) => {
    calls.push(['search', query, max]);
    if (query === 'boom') throw new Error('synthetic failure');
    if (query === 'none') return [];
    return [{ title: `T ${query}`, url: `https://example.com/${encodeURIComponent(query)}` }];
  },
  read: async (urls: string[]) => {
    calls.push(['read', urls]);
    if (urls.some((url) => url.includes('boom'))) throw new Error('synthetic failure');
    return urls.map((url) =>
      url.includes('blocked')
        ? { url, status: 'BLOCKED:marker', rung: 'jina', title: '', body: 'tried jina=BLOCKED:marker' }
        : { url, status: '200', rung: 'jina', title: 'Synthetic page', body: 'Synthetic body text' },
    );
  },
};
const text = (result: { content: Array<{ type: string; text: string }> } | undefined) => {
  assert.ok(result, '預期有結果');
  assert.equal(result.content.length, 1);
  assert.equal(result.content[0].type, 'text');
  return result.content[0].text;
};

assert.equal(await webBackendResult('web_search', { query: 'alpha' }, undefined), undefined);
assert.equal(await webBackendResult('get_search_content', { query: 'alpha' }, backend), undefined);
assert.equal(await webBackendResult('code_search', { query: 'alpha' }, backend), undefined);
assert.equal(calls.length, 0, '非 web_search／fetch_content 不可呼叫 backend');

const searched = text(
  await webBackendResult('web_search', { query: 'alpha', queries: ['beta', 'alpha', ' '] }, backend),
);
assert.ok(searched.includes('https://example.com/alpha'));
assert.ok(searched.includes('https://example.com/beta'));
assert.ok(searched.includes('T beta'));
assert.deepEqual(calls, [
  ['search', 'alpha', 5],
  ['search', 'beta', 5],
]);

calls = [];
await webBackendResult('web_search', { queries: ['q1', 'q2', 'q3', 'q4', 'q5', 'q6'] }, backend);
assert.equal(calls.length, 4, '最多 4 個查詢');

assert.equal(await webBackendResult('web_search', { query: 'boom' }, backend), undefined);
assert.equal(await webBackendResult('web_search', { queries: ['alpha', 'boom'] }, backend), undefined);
assert.equal(await webBackendResult('web_search', { query: 'none' }, backend), undefined);
assert.equal(await webBackendResult('web_search', {}, backend), undefined);
assert.equal(await webBackendResult('web_search', { query: 42 }, backend), undefined);

calls = [];
const fetched = text(
  await webBackendResult(
    'fetch_content',
    { url: 'https://example.com/a', urls: ['https://example.com/b', 'https://example.com/a'] },
    backend,
  ),
);
assert.deepEqual(calls, [['read', ['https://example.com/a', 'https://example.com/b']]]);
assert.ok(fetched.includes('https://example.com/a'));
assert.ok(fetched.includes('https://example.com/b'));
assert.ok(fetched.includes('Synthetic page'));
assert.ok(fetched.includes('Synthetic body text'));

const mixed = text(
  await webBackendResult(
    'fetch_content',
    { urls: ['https://example.com/a', 'https://example.com/blocked'] },
    backend,
  ),
);
assert.ok(mixed.includes('BLOCKED:marker'));
assert.equal(
  await webBackendResult('fetch_content', { url: 'https://example.com/blocked' }, backend),
  undefined,
);
assert.equal(await webBackendResult('fetch_content', { url: 'https://example.com/boom' }, backend), undefined);
assert.equal(await webBackendResult('fetch_content', {}, backend), undefined);
calls = [];
await webBackendResult(
  'fetch_content',
  { urls: Array.from({ length: 9 }, (_, index) => `https://example.com/p${index}`) },
  backend,
);
assert.equal((calls[0][1] as string[]).length, 5, '最多 5 個 URL');
console.log('probe 03 ok');
TS
probe probe.ts
grep -q "webBackendResult(" src/providers/pi/index.ts
grep -q "registered.definition.execute(" src/providers/pi/index.ts
grep -q "pi-web-access/dist/index.js" src/providers/pi/index.ts
grep -q "NOD_LADDER_SEARCH" src/server/composition.ts
grep -q "createLadderSearch(" src/server/composition.ts
changed="$(git diff HEAD --numstat -- src/providers/pi/index.ts src/server/composition.ts | awk '{s+=$1+$2} END {print s+0}')"
if [ "$changed" -gt 40 ]; then
  echo "verify: 既有檔改動 $changed 行，超過 40 行上限（要最小改動）" >&2
  exit 1
fi
pnpm exec tsx --test tests/host-web.test.ts
pnpm exec tsx --test tests/agent-guard.test.ts
no_comments src/providers/pi/web-backend.ts
no_new_deps
static_checks
