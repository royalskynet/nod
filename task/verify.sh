#!/usr/bin/env bash
set -e
. /Users/51mini/dev/ether-projects/plans/nod-nodocker-20261203/design-v2/lib/common.sh
cat > "$P/probe.ts" <<'TS'
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
const seen: Array<{ path: string; query: Record<string, string>; authorization?: string }> = [];
const server = createServer((request, response) => {
  const url = new URL(request.url ?? '/', 'http://127.0.0.1');
  const query = Object.fromEntries(url.searchParams);
  seen.push({ path: url.pathname, query, authorization: request.headers.authorization });
  const json = (status: number, body: unknown) => {
    response.writeHead(status, { 'content-type': 'application/json' });
    response.end(typeof body === 'string' ? body : JSON.stringify(body));
  };
  if (url.pathname === '/api/readiness') return json(200, { status: 'ready', mcpReady: true });
  if (url.pathname === '/api/observations')
    return json(
      200,
      query.limit === '2'
        ? [{ id: 4, title: 'Array obs', narrative: 'array narrative' }]
        : {
            [query.limit === '4' ? 'observations' : 'items']: [
              { id: 3, title: 'Recent obs', narrative: 'recent narrative', created_at: '2026-12-02T00:00:00.000Z' },
              'not an object',
              { title: 'no id' },
            ],
            hasMore: false,
            limit: Number(query.limit),
            offset: 0,
          },
    );
  if (url.pathname === '/api/search') {
    if (query.query === 'explode') return json(500, 'SYNTHETIC-PRIVATE-BODY');
    if (query.query === 'garbage') return json(200, 'SYNTHETIC-PRIVATE-BODY not json');
    if (query.query === 'slow') return void setTimeout(() => json(200, { results: {} }), 3000);
    if (query.query === 'sparse') return json(200, { sessions: 'nope', query: 'sparse', totalResults: 0 });
    if (query.query === 'legacy')
      return json(200, { results: { observations: [{ id: 11, title: 'Legacy shape', narrative: 'legacy' }] } });
    if (query.format !== 'json')
      return json(200, { content: [{ type: 'text', text: 'SYNTHETIC-PRIVATE-BODY markdown blob' }] });
    if (query.query === 'blob') return json(200, { content: [{ type: 'text', text: 'SYNTHETIC-PRIVATE-BODY' }] });
    return json(200, {
      ...{
        observations: [
          {
            id: 1,
            title: 'Synthetic obs',
            narrative: 'N'.repeat(5000),
            project: 'synthetic',
            created_at_epoch: 1764892800000,
          },
          { id: 2, subtitle: 'Sub only', text: 'short text' },
        ],
        sessions: [{ id: 9, request: 'Synthetic session', learned: 'Synthetic learned', created_at: '2026-12-01T00:00:00.000Z' }],
        prompts: [{ id: 5, prompt_text: 'Synthetic prompt' }],
      },
      query: query.query,
      totalResults: 4,
    });
  }
  json(404, { error: 'not found' });
});
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = (server.address() as AddressInfo).port;
const base = `http://127.0.0.1:${port}`;
const { createClaudeMem } = await import('../../src/providers/claude-mem/index.ts');

for (const bad of [
  'http://10.0.0.5:37702',
  'https://example.com',
  'https://127.0.0.1:37702',
  'http://127.0.0.1.evil.test:37702',
  'http://user:pw@127.0.0.1:37702',
  'not a url',
])
  assert.throws(() => createClaudeMem({ url: bad }), `應拒絕 ${bad}`);
createClaudeMem({ url: 'http://localhost:37702' });
createClaudeMem({ url: 'http://[::1]:37702/' });

const memory = createClaudeMem({ url: `${base}/`, token: 'synthetic-token' });
assert.equal(await memory.ready(), true);
const items = await memory.search('  alpha  ', 5);
assert.deepEqual(seen.at(-1), {
  path: '/api/search',
  query: { query: 'alpha', limit: '5', format: 'json' },
  authorization: 'Bearer synthetic-token',
});
assert.equal(items.length, 4);
assert.deepEqual(
  { ...items[0], text: items[0].text.length },
  {
    id: '1',
    kind: 'observation',
    title: 'Synthetic obs',
    text: 600,
    project: 'synthetic',
    at: new Date(1764892800000).toISOString(),
  },
);
assert.deepEqual(items[1], { id: '2', kind: 'observation', title: 'Sub only', text: 'short text' });
assert.deepEqual(items[2], {
  id: '9',
  kind: 'session',
  title: 'Synthetic session',
  text: 'Synthetic learned',
  at: '2026-12-01T00:00:00.000Z',
});
assert.deepEqual(items[3], {
  id: '5',
  kind: 'prompt',
  title: 'Synthetic prompt',
  text: 'Synthetic prompt',
});
await memory.search('alpha', 999);
assert.equal(seen.at(-1)!.query.limit, '20');
const count = seen.length;
assert.deepEqual(await memory.search('   '), []);
assert.equal(seen.length, count, '空查詢不可發請求');
assert.deepEqual(await memory.search('sparse'), []);
assert.deepEqual(await memory.search('legacy'), [
  { id: '11', kind: 'observation', title: 'Legacy shape', text: 'legacy' },
]);
await assert.rejects(memory.search('blob'), (error: Error) => {
  assert.equal(error.message.includes('SYNTHETIC-PRIVATE-BODY'), false);
  assert.match(error.message, /unsupported shape/);
  return true;
});

for (const query of ['explode', 'garbage'])
  await assert.rejects(memory.search(query), (error: Error) => {
    assert.equal(error.message.includes('SYNTHETIC-PRIVATE-BODY'), false, '錯誤訊息不可含回應內文');
    assert.equal(error.message.includes(query), false, '錯誤訊息不可含 query');
    assert.ok(error.message.includes('/api/search'));
    return true;
  });
await assert.rejects(memory.search('explode'), /500/);

const recent = await memory.recent(3);
assert.deepEqual(seen.at(-1)!.path, '/api/observations');
assert.equal(seen.at(-1)!.query.limit, '3');
assert.deepEqual(recent, [
  {
    id: '3',
    kind: 'observation',
    title: 'Recent obs',
    text: 'recent narrative',
    at: '2026-12-02T00:00:00.000Z',
  },
]);
assert.equal((await memory.recent(4)).length, 1, '也接受 observations 鍵');
assert.deepEqual(await memory.recent(2), [
  { id: '4', kind: 'observation', title: 'Array obs', text: 'array narrative' },
]);

const quick = createClaudeMem({ url: base, timeoutMs: 200 });
const started = Date.now();
await assert.rejects(quick.search('slow'));
assert.ok(Date.now() - started < 2000, '逾時要在 2 秒內結束');
server.closeAllConnections();
await new Promise((resolve) => server.close(resolve));
assert.equal(await memory.ready(), false, 'worker 不在時 ready 回 false 且不丟錯');
console.log('probe 05 ok');
TS
probe probe.ts
pnpm exec tsx --test tests/host-memory.test.ts
no_comments src/ports/session-memory.ts src/providers/claude-mem/index.ts tests/host-memory.test.ts
if grep -nE "memory/save|sessions/(init|observations|summarize)|method: *'(POST|PUT|DELETE|PATCH)'" src/providers/claude-mem/index.ts; then
  echo "verify: claude-mem client 不可有寫入端點" >&2
  exit 1
fi
no_new_deps
static_checks
[ "$(git ls-files -co --exclude-standard -- $(cat task/scope.txt) | sort | xargs cat 2>/dev/null | shasum | cut -c1-40)" != "c7743cc2442705823db3e2079face68dfdf6b317" ]
