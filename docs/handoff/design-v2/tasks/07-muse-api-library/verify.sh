#!/usr/bin/env bash
set -e
. ${DESIGN_V2:-docs/handoff/design-v2}/lib/common.sh
cat > "$P/probe.ts" <<'TS'
import assert from 'node:assert/strict';
import { mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Fastify from 'fastify';
import { registerLocalAccess } from '../../src/server/access.ts';
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, 'workspace');
const put = (path: string, content = 'hello') => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), content);
};
put('note.txt');
put('.hidden');
put('shared/a.md');
put('shared/pic.PNG');
put('shared/deep/b.docx');
put('shared/node_modules/z.js');
put('shared/.git/config');
put('.nod/outputs/x.txt');
put('media/clip.mp4');
put('bad$name/x.txt');
symlinkSync('/etc', join(root, 'shared/link'));
symlinkSync('/tmp', join(root, 'outside-link'));
for (let index = 0; index < 520; index += 1) put(`big/f${index}.txt`, 'x');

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
const get = async (url: string, auth = true) => {
  const response = await app.inject({
    method: 'GET',
    url,
    headers: { host: '127.0.0.1:4377', ...(auth ? { authorization: `Bearer ${key}` } : {}) },
  });
  return { status: response.statusCode, body: response.body ? JSON.parse(response.body) : undefined, raw: response.body };
};

assert.equal((await get('/api/muse/spaces', false)).status, 401);
assert.equal((await get('/api/muse/library', false)).status, 401);

const spaces = await get('/api/muse/spaces');
assert.equal(spaces.status, 200);
assert.equal(spaces.body.available, true);
assert.deepEqual(
  spaces.body.spaces.map((space: { id: string }) => space.id),
  ['_root', 'big', 'media', 'shared'],
);
const byId = Object.fromEntries(spaces.body.spaces.map((space: { id: string }) => [space.id, space]));
assert.equal(byId._root.name, 'Home');
assert.equal(byId._root.files, 1);
assert.equal(byId.shared.files, 3);
assert.equal(byId.big.files, 500);
assert.ok(!Number.isNaN(Date.parse(byId.shared.updatedAt)));
assert.equal(spaces.raw.includes(root), false, '不可回傳主機絕對路徑');

const paths = (body: { files: Array<{ path: string }> }) => body.files.map((file) => file.path).sort();
const shared = await get('/api/muse/library?space=shared');
assert.equal(shared.status, 200);
assert.deepEqual(paths(shared.body), ['a.md', 'deep/b.docx']);
assert.equal(shared.body.truncated, false);
const row = shared.body.files.find((file: { path: string }) => file.path === 'a.md');
assert.deepEqual(
  { ...row, updatedAt: typeof row.updatedAt },
  { space: 'shared', path: 'a.md', name: 'a.md', ext: 'md', size: 5, kind: 'file', updatedAt: 'string' },
);
const media = await get('/api/muse/library?space=shared&kind=media');
assert.deepEqual(paths(media.body), ['pic.PNG']);
assert.equal(media.body.files[0].ext, 'png');
assert.equal(media.body.files[0].kind, 'media');
assert.deepEqual(paths((await get('/api/muse/library?space=_root')).body), ['note.txt']);
const allMedia = await get('/api/muse/library?kind=media');
assert.deepEqual(
  allMedia.body.files.map((file: { space: string; path: string }) => `${file.space}/${file.path}`).sort(),
  ['media/clip.mp4', 'shared/pic.PNG'],
);
const big = await get('/api/muse/library?space=big');
assert.equal(big.body.files.length, 500);
assert.equal(big.body.truncated, true);
assert.equal(shared.raw.includes(root), false);

for (const space of ['..%2Fx', '.nod', 'bad%24name', '%2Fetc', 'a%2Fb'])
  assert.equal((await get(`/api/muse/library?space=${space}`)).status, 400, space);
assert.equal((await get('/api/muse/library?space=shared&kind=zzz')).status, 400);
assert.equal((await get('/api/muse/library?space=outside-link')).status, 404);
assert.equal((await get('/api/muse/library?space=nope')).status, 404);

const { resolveInside } = await import('../../src/server/muse/paths.ts');
await assert.rejects(resolveInside(root, 'shared', '..', '..', 'x'));
await assert.rejects(resolveInside(root, 'shared', 'link', 'passwd'));
await assert.rejects(resolveInside(root, '/etc/passwd'));
await assert.rejects(resolveInside(root, 'shared', 'a\\b'));
assert.ok((await resolveInside(root, 'shared', 'a.md')).endsWith('a.md'));
await app.close();

for (const workspace of [async () => undefined, async () => join(here, 'missing')]) {
  const off = await build(workspace);
  const response = await off.inject({
    method: 'GET',
    url: '/api/muse/spaces',
    headers: { host: '127.0.0.1:4377', authorization: `Bearer ${key}` },
  });
  assert.equal(response.statusCode, 200);
  assert.deepEqual(JSON.parse(response.body), { available: false, spaces: [] });
  const library = await off.inject({
    method: 'GET',
    url: '/api/muse/library',
    headers: { host: '127.0.0.1:4377', authorization: `Bearer ${key}` },
  });
  assert.deepEqual(JSON.parse(library.body), { available: false, files: [], truncated: false });
  await off.close();
}
console.log('probe 07 ok');
TS
probe probe.ts
grep -q "registerMuseRoutes(app" src/server/composition.ts
changed="$(git diff HEAD --numstat -- src/server/composition.ts | awk '{s+=$1+$2} END {print s+0}')"
if [ "$changed" -gt 20 ]; then
  echo "verify: composition.ts 改動 $changed 行，超過 20 行上限" >&2
  exit 1
fi
pnpm exec tsx --test tests/muse-api.test.ts
no_comments src/server/muse/index.ts src/server/muse/library.ts src/server/muse/paths.ts tests/muse-api.test.ts
no_new_deps
static_checks
