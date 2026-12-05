#!/usr/bin/env bash
set -e
. ${DESIGN_V2:-docs/handoff/design-v2}/lib/common.sh
cat > "$P/probe.ts" <<'TS'
import assert from 'node:assert/strict';
import { mkdirSync, utimesSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Fastify from 'fastify';
import { registerLocalAccess } from '../../src/server/access.ts';
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, 'workspace');
const put = (path: string, at: string, content = 'hello') => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), content);
  utimesSync(join(root, path), new Date(at), new Date(at));
};
put('note.txt', '2026-12-01T10:00:00.000Z');
put('shared/Report-Alpha.md', '2026-12-03T10:00:00.000Z');
put('shared/pic.png', '2026-12-02T10:00:00.000Z');
put(
  'muse/goals.json',
  '2026-12-04T23:00:00.000Z',
  JSON.stringify({ version: 1, items: [{ id: 'g1', title: 'Learn ALPHA basics' }, { id: 'g2', title: 'Other', detail: 'nothing' }] }),
);
put(
  'muse/ideas.json',
  '2026-12-04T23:00:00.000Z',
  JSON.stringify({ version: 1, items: [{ id: 'i1', title: 'Idea', detail: 'about alpha things' }] }),
);
const { registerMuseRoutes } = await import('../../src/server/muse/index.ts');
const key = 'k'.repeat(43);
const headers = { host: '127.0.0.1:4377', authorization: `Bearer ${key}` };
const build = async (deps: Record<string, unknown>) => {
  const app = Fastify();
  registerLocalAccess(app, 4377, { key, bearer: true });
  registerMuseRoutes(app, deps as never);
  await app.ready();
  return app;
};
const get = async (app: Awaited<ReturnType<typeof build>>, url: string, auth = true) => {
  const response = await app.inject({ method: 'GET', url, headers: auth ? headers : { host: '127.0.0.1:4377' } });
  return { status: response.statusCode, body: response.body ? JSON.parse(response.body) : undefined };
};
let memoryFails = false;
const memoryCalls: unknown[][] = [];
const memory = {
  ready: async () => true,
  recent: async (limit?: number) => {
    memoryCalls.push(['recent', limit]);
    if (memoryFails) throw new Error('claude-mem /api/observations failed: HTTP 503');
    return [
      { id: '7', kind: 'observation' as const, title: 'Synthetic memory', text: 'M'.repeat(500), at: '2026-12-04T10:00:00.000Z' },
      { id: '8', kind: 'observation' as const, title: '', text: 'untitled', at: '2026-11-01T00:00:00.000Z' },
      { id: '9', kind: 'observation' as const, title: 'No time', text: 'skipped' },
    ];
  },
  search: async (query: string, limit?: number) => {
    memoryCalls.push(['search', query, limit]);
    if (memoryFails) throw new Error('claude-mem /api/search failed: HTTP 503');
    return [{ id: '7', kind: 'observation' as const, title: 'Synthetic memory', text: 'alpha memory', project: 'synthetic', at: '2026-12-04T10:00:00.000Z' }];
  },
};
const tasks = async () => [
  { id: 't1', title: 'Old task', status: 'done', updatedAt: '2026-11-30T10:00:00.000Z', result: 'Finished the synthetic task' },
  { id: 't2', title: 'New task', status: 'working', updatedAt: '2026-12-05T10:00:00.000Z', result: null, now: 'Drafting' },
  { id: 't3', title: 'Bare task', status: 'waiting', updatedAt: '2026-12-02T12:00:00.000Z' },
];

const full = await build({ workspace: async () => root, tasks, memory });
assert.equal((await get(full, '/api/muse/feed', false)).status, 401);
assert.equal((await get(full, '/api/muse/search?q=alpha', false)).status, 401);
const feed = await get(full, '/api/muse/feed');
assert.equal(feed.status, 200);
assert.deepEqual(feed.body.sources, { tasks: 'ok', files: 'ok', memory: 'ok' });
assert.deepEqual(
  feed.body.cards.map((card: { id: string }) => card.id),
  [
    'task:t2',
    'memory:7',
    'file:shared/Report-Alpha.md',
    'task:t3',
    'file:shared/pic.png',
    'file:_root/note.txt',
    'task:t1',
    'memory:8',
  ],
);
const card = Object.fromEntries(feed.body.cards.map((entry: { id: string }) => [entry.id, entry]));
assert.deepEqual(card['task:t2'], { id: 'task:t2', title: 'New task', summary: 'Drafting', time: '2026-12-05T10:00:00.000Z', source: 'task' });
assert.equal(card['task:t1'].summary, 'Finished the synthetic task');
assert.equal(card['task:t3'].summary, 'waiting');
assert.equal(card['memory:7'].summary.length, 200);
assert.equal(card['memory:8'].title, 'Session note');
assert.equal(card['file:_root/note.txt'].summary, 'Home/note.txt');
assert.equal(card['file:shared/pic.png'].title, 'pic.png');
assert.equal(card['file:shared/pic.png'].source, 'file');
assert.deepEqual(memoryCalls[0], ['recent', 20]);

const search = await get(full, '/api/muse/search?q=%20Alpha%20');
assert.equal(search.status, 200);
assert.equal(search.body.query, 'Alpha');
assert.deepEqual(search.body.files.map((file: { path: string }) => file.path), ['Report-Alpha.md']);
assert.deepEqual(search.body.goals.map((goal: { id: string }) => goal.id), ['g1']);
assert.deepEqual(search.body.ideas.map((idea: { id: string }) => idea.id), ['i1']);
assert.deepEqual(search.body.memory, [
  { kind: 'observation', title: 'Synthetic memory', text: 'alpha memory', project: 'synthetic', at: '2026-12-04T10:00:00.000Z' },
]);
assert.deepEqual(search.body.sources, { files: 'ok', memory: 'ok' });
assert.deepEqual(memoryCalls.at(-1), ['search', 'Alpha', 10]);
assert.equal((await get(full, '/api/muse/search')).status, 400);
assert.equal((await get(full, '/api/muse/search?q=%20%20')).status, 400);
assert.equal((await get(full, `/api/muse/search?q=${'x'.repeat(201)}`)).status, 400);

memoryFails = true;
const degraded = await get(full, '/api/muse/feed');
assert.equal(degraded.status, 200);
assert.deepEqual(degraded.body.sources, { tasks: 'ok', files: 'ok', memory: 'unavailable' });
assert.equal(degraded.body.cards.length, 6);
const degradedSearch = await get(full, '/api/muse/search?q=alpha');
assert.equal(degradedSearch.status, 200);
assert.deepEqual(degradedSearch.body.memory, []);
assert.equal(degradedSearch.body.sources.memory, 'unavailable');
assert.equal(degradedSearch.body.files.length, 1);
await full.close();

const bare = await build({ workspace: async () => undefined });
const empty = await get(bare, '/api/muse/feed');
assert.deepEqual(empty.body, { cards: [], sources: { tasks: 'off', files: 'off', memory: 'off' } });
const emptySearch = await get(bare, '/api/muse/search?q=alpha');
assert.deepEqual(emptySearch.body, { query: 'alpha', files: [], goals: [], ideas: [], memory: [], sources: { files: 'off', memory: 'off' } });
await bare.close();

const broken = await build({
  workspace: async () => root,
  tasks: async () => {
    throw new Error('synthetic task failure');
  },
});
const partial = await get(broken, '/api/muse/feed');
assert.equal(partial.status, 200);
assert.deepEqual(partial.body.sources, { tasks: 'unavailable', files: 'ok', memory: 'off' });
assert.equal(partial.body.cards.length, 3);
await broken.close();
console.log('probe feed search ok');
TS
probe probe.ts
grep -q "NOD_CLAUDE_MEM_UI" src/server/composition.ts
changed="$(git diff HEAD --numstat -- src/server/composition.ts | awk '{s+=$1+$2} END {print s+0}')"
if [ "$changed" -gt 15 ]; then
  echo "verify: composition.ts 改動 $changed 行，超過 15 行上限" >&2
  exit 1
fi
pnpm exec tsx --test tests/muse-api.test.ts
no_comments src/server/muse/index.ts src/server/muse/feed.ts
no_new_deps
static_checks
