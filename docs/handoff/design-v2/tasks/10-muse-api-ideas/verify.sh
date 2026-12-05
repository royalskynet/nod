#!/usr/bin/env bash
set -e
. ${DESIGN_V2:-docs/handoff/design-v2}/lib/common.sh
cat > "$P/probe.ts" <<'TS'
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Fastify from 'fastify';
import { registerLocalAccess } from '../../src/server/access.ts';
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, 'workspace');
mkdirSync(root, { recursive: true });
const { registerMuseRoutes } = await import('../../src/server/muse/index.ts');
const key = 'k'.repeat(43);
const build = async (workspace: () => Promise<string | undefined>) => {
  const app = Fastify();
  registerLocalAccess(app, 4377, { key, bearer: true });
  registerMuseRoutes(app, { workspace });
  await app.ready();
  return app;
};
const app = await build(async () => root);
const call = async (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, body?: unknown, auth = true, target = app) => {
  const response = await target.inject({
    method,
    url,
    headers: {
      host: '127.0.0.1:4377',
      ...(auth ? { authorization: `Bearer ${key}` } : {}),
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    ...(body === undefined ? {} : { payload: JSON.stringify(body) }),
  });
  return { status: response.statusCode, body: response.body ? JSON.parse(response.body) : undefined };
};

assert.equal((await call('GET', '/api/muse/ideas', undefined, false)).status, 401);
assert.equal((await call('POST', '/api/muse/ideas', { title: 'x' }, false)).status, 401);
assert.deepEqual((await call('GET', '/api/muse/ideas')).body, { available: true, invalid: false, ideas: [] });

const idea = await call('POST', '/api/muse/ideas', { title: 'Synthetic idea', detail: 'why' });
assert.equal(idea.status, 201);
assert.equal(idea.body.idea.title, 'Synthetic idea');
assert.equal('done' in idea.body.idea, false);
assert.equal(idea.body.idea.group, '');
const grouped = await call('POST', '/api/muse/ideas', { title: 'Grouped idea', group: '  Productivity  ' });
assert.equal(grouped.body.idea.group, 'Productivity');
assert.equal((await call('POST', '/api/muse/ideas', { title: 'Bad group', group: 'g'.repeat(61) })).status, 400);
assert.equal((await call('DELETE', `/api/muse/ideas/${grouped.body.idea.id}`)).status, 204);
assert.equal((await call('GET', '/api/muse/ideas')).body.ideas.length, 1);
assert.equal((await call('DELETE', `/api/muse/ideas/${idea.body.idea.id}`)).status, 204);
assert.deepEqual((await call('GET', '/api/muse/ideas')).body.ideas, []);

writeFileSync(
  join(root, 'muse/ideas.json'),
  JSON.stringify({
    version: 1,
    items: [
      { id: 'agent-1', title: 'Written by the agent', detail: 5, createdAt: 'not a date' },
      { id: 'agent-1', title: 'Duplicate id' },
      { id: '', title: 'No id' },
      { id: 'agent-2', title: '   ' },
      { id: 'agent-3', title: 'x'.repeat(201) },
      'not an object',
      { id: 'agent-4', title: 'Long detail', detail: 'z'.repeat(5000), group: 9 },
    ],
  }),
);
const tolerant = await call('GET', '/api/muse/ideas');
assert.equal(tolerant.body.invalid, false);
assert.deepEqual(tolerant.body.ideas.map((entry: { id: string }) => entry.id), ['agent-1', 'agent-4']);
assert.equal(tolerant.body.ideas[0].detail, '');
assert.ok(!Number.isNaN(Date.parse(tolerant.body.ideas[0].createdAt)));
assert.equal(tolerant.body.ideas[1].detail.length, 2000);
assert.equal(tolerant.body.ideas[1].group, '');
assert.equal((await call('POST', '/api/muse/ideas', { title: 'After agent' })).status, 201);
assert.equal((await call('GET', '/api/muse/ideas')).body.ideas.length, 3);

assert.deepEqual(readdirSync(join(root, 'muse')).sort(), ['ideas.json'], '不可留下暫存檔');
assert.equal((await call('PATCH', '/api/muse/ideas/agent-1', { title: 'x' })).status, 404, 'ideas 沒有 PATCH');
const brokenIdeas = '{ this is not json';
writeFileSync(join(root, 'muse/ideas.json'), brokenIdeas);
assert.deepEqual((await call('GET', '/api/muse/ideas')).body, { available: true, invalid: true, ideas: [] });
assert.equal((await call('POST', '/api/muse/ideas', { title: 'Must not clobber' })).status, 409);
assert.equal(readFileSync(join(root, 'muse/ideas.json'), 'utf8'), brokenIdeas, '壞檔不可被覆寫');
rmSync(join(root, 'muse/ideas.json'));
const before = await call('GET', '/api/muse/goals');
assert.equal(before.status, 200, 'goals 路由仍在');
await app.close();

const off = await build(async () => undefined);
assert.deepEqual((await call('GET', '/api/muse/ideas', undefined, true, off)).body, { available: false, invalid: false, ideas: [] });
assert.equal((await call('POST', '/api/muse/ideas', { title: 'x' }, true, off)).status, 503);
await off.close();
void existsSync;
void mkdirSync;
void symlinkSync;
console.log('probe ideas ok');
TS
probe probe.ts
if ! git diff --quiet HEAD -- src/server/composition.ts src/server/app.ts src/server/db.ts; then
  echo "verify: 不可改 composition.ts／app.ts／db.ts" >&2
  exit 1
fi
pnpm exec tsx --test tests/muse-api.test.ts
no_comments src/server/muse/index.ts src/server/muse/lists.ts
no_new_deps
static_checks
