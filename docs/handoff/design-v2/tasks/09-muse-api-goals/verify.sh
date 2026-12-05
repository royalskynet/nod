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

assert.equal((await call('GET', '/api/muse/goals', undefined, false)).status, 401);
assert.equal((await call('POST', '/api/muse/goals', { title: 'x' }, false)).status, 401);
assert.deepEqual((await call('GET', '/api/muse/goals')).body, { available: true, invalid: false, goals: [] });

const first = await call('POST', '/api/muse/goals', { title: '  Ship the synthetic plan  ', detail: 'Step one' });
assert.equal(first.status, 201);
const goal = first.body.goal;
assert.equal(goal.title, 'Ship the synthetic plan');
assert.equal(goal.detail, 'Step one');
assert.equal(goal.done, false);
assert.match(goal.id, /^[0-9a-f-]{36}$/);
assert.ok(!Number.isNaN(Date.parse(goal.createdAt)));
const second = await call('POST', '/api/muse/goals', { title: 'Second goal' });
assert.equal(second.body.goal.detail, '');
const stored = JSON.parse(readFileSync(join(root, 'muse/goals.json'), 'utf8'));
assert.equal(stored.version, 1);
assert.equal(stored.items.length, 2);
assert.deepEqual(readdirSync(join(root, 'muse')).sort(), ['goals.json'], '不可留下暫存檔');

const patched = await call('PATCH', `/api/muse/goals/${goal.id}`, { done: true });
assert.equal(patched.status, 200);
assert.equal(patched.body.goal.done, true);
assert.equal(patched.body.goal.title, 'Ship the synthetic plan');
assert.equal((await call('PATCH', `/api/muse/goals/${goal.id}`, { title: 'Renamed' })).body.goal.title, 'Renamed');
assert.equal((await call('PATCH', `/api/muse/goals/${goal.id}`, {})).status, 400);
assert.equal((await call('PATCH', `/api/muse/goals/${goal.id}`, { done: 'yes' })).status, 400);
assert.equal((await call('PATCH', '/api/muse/goals/missing', { done: true })).status, 404);
for (const body of [{}, { title: '   ' }, { title: 'x'.repeat(201) }, { title: 'ok', detail: 'y'.repeat(2001) }, { title: 7 }])
  assert.equal((await call('POST', '/api/muse/goals', body)).status, 400, JSON.stringify(body).slice(0, 40));
const listed = await call('GET', '/api/muse/goals');
assert.deepEqual(listed.body.goals.map((entry: { title: string }) => entry.title), ['Renamed', 'Second goal']);
assert.equal((await call('DELETE', `/api/muse/goals/${second.body.goal.id}`)).status, 204);
assert.equal((await call('DELETE', `/api/muse/goals/${second.body.goal.id}`)).status, 404);
assert.equal((await call('GET', '/api/muse/goals')).body.goals.length, 1);


const broken = '{ this is not json';
writeFileSync(join(root, 'muse/goals.json'), broken);
assert.deepEqual((await call('GET', '/api/muse/goals')).body, { available: true, invalid: true, goals: [] });
assert.equal((await call('POST', '/api/muse/goals', { title: 'Must not clobber' })).status, 409);
assert.equal(readFileSync(join(root, 'muse/goals.json'), 'utf8'), broken, '壞檔不可被覆寫');
writeFileSync(join(root, 'muse/goals.json'), JSON.stringify({ items: 'nope' }));
assert.equal((await call('GET', '/api/muse/goals')).body.invalid, true);

writeFileSync(
  join(root, 'muse/goals.json'),
  JSON.stringify({ version: 1, items: Array.from({ length: 200 }, (_, index) => ({ id: `g${index}`, title: `Goal ${index}` })) }),
);
assert.equal((await call('GET', '/api/muse/goals')).body.goals.length, 200);
assert.equal((await call('POST', '/api/muse/goals', { title: 'One too many' })).status, 409);

rmSync(join(root, 'muse'), { recursive: true });
const outside = join(here, 'outside');
mkdirSync(outside);
writeFileSync(join(outside, 'goals.json'), JSON.stringify({ version: 1, items: [{ id: 'leak', title: 'Outside secret' }] }));
symlinkSync(outside, join(root, 'muse'));
const linked = await call('GET', '/api/muse/goals');
assert.deepEqual(linked.body.goals, []);
assert.equal(linked.body.invalid, true);
assert.notEqual((await call('POST', '/api/muse/goals', { title: 'Through link' })).status, 201);
assert.equal(JSON.parse(readFileSync(join(outside, 'goals.json'), 'utf8')).items.length, 1);
assert.equal(existsSync(join(outside, 'ideas.json')), false);
await app.close();

const off = await build(async () => undefined);
assert.deepEqual((await call('GET', '/api/muse/goals', undefined, true, off)).body, { available: false, invalid: false, goals: [] });
assert.equal((await call('POST', '/api/muse/goals', { title: 'x' }, true, off)).status, 503);
await off.close();
console.log('probe goals ok');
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
