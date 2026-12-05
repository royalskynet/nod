#!/usr/bin/env bash
set -e
. ${DESIGN_V2:-docs/handoff/design-v2}/lib/common.sh
cat > "$P/probe.ts" <<'TS'
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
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
put('note.txt', 'root note');
put('shared/a.md');
put('shared/page.html', '<script>synthetic</script>');
put('shared/報告.md', 'unicode');
put('shared/deep/b.docx', 'deep');
put('shared/.git/config', 'hidden');
put('shared/node_modules/z.js', 'module');
symlinkSync('/etc', join(root, 'shared/link'));
symlinkSync(join(root, 'shared/a.md'), join(root, 'shared/alias.md'));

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
const headers = { host: '127.0.0.1:4377', authorization: `Bearer ${key}` };
const file = (space: string, path: string, auth = true) =>
  app.inject({
    method: 'GET',
    url: `/api/muse/library/file?space=${encodeURIComponent(space)}&path=${encodeURIComponent(path)}`,
    headers: auth ? headers : { host: '127.0.0.1:4377' },
  });
const create = (name: unknown, auth = true, target = app) =>
  target.inject({
    method: 'POST',
    url: '/api/muse/spaces',
    headers: { ...(auth ? headers : { host: '127.0.0.1:4377' }), 'content-type': 'application/json' },
    payload: JSON.stringify({ name }),
  });

assert.equal((await file('shared', 'a.md', false)).statusCode, 401);
assert.equal((await create('x', false)).statusCode, 401);

const ok = await file('shared', 'a.md');
assert.equal(ok.statusCode, 200);
assert.equal(ok.body, 'hello');
assert.match(String(ok.headers['content-type']), /^application\/octet-stream/);
assert.match(String(ok.headers['content-disposition']), /^attachment;/);
assert.ok(String(ok.headers['content-disposition']).includes('a.md'));
assert.equal(ok.headers['x-content-type-options'], 'nosniff');
assert.equal(Number(ok.headers['content-length']), 5);

const html = await file('shared', 'page.html');
assert.equal(html.statusCode, 200);
assert.match(String(html.headers['content-type']), /^application\/octet-stream/);
assert.match(String(html.headers['content-disposition']), /^attachment;/);

const unicode = await file('shared', '報告.md');
assert.equal(unicode.statusCode, 200);
assert.equal(unicode.body, 'unicode');
assert.ok(String(unicode.headers['content-disposition']).includes(encodeURIComponent('報告.md')));
assert.equal((await file('shared', 'deep/b.docx')).body, 'deep');
assert.equal((await file('_root', 'note.txt')).body, 'root note');

for (const path of ['../note.txt', 'deep/../../note.txt', '/etc/passwd', '.git/config', 'node_modules/z.js', 'a\\b', ''])
  assert.equal((await file('shared', path)).statusCode, 400, `path ${path}`);
for (const path of ['link/passwd', 'alias.md', 'missing.md', 'deep']) {
  const response = await file('shared', path);
  assert.equal(response.statusCode, 404, `path ${path}`);
  assert.equal(response.body.includes('root:'), false);
  assert.equal(response.body.includes(root), false, '錯誤訊息不可含主機路徑');
}
assert.equal((await file('..', 'note.txt')).statusCode, 400);
assert.equal((await file('nope', 'a.md')).statusCode, 404);

const made = await create('Research 2026');
assert.equal(made.statusCode, 201);
assert.deepEqual(JSON.parse(made.body), {
  space: { id: 'Research 2026', name: 'Research 2026', files: 0, updatedAt: null },
});
assert.ok(statSync(join(root, 'Research 2026')).isDirectory());
assert.equal((await create('Research 2026')).statusCode, 409);
assert.equal((await create('shared')).statusCode, 409);
for (const name of ['../x', '.hidden', '_root', 'a/b', '', 'node_modules', 'x'.repeat(65), 42, null])
  assert.equal((await create(name)).statusCode, 400, `name ${String(name)}`);
assert.equal(existsSync(join(here, 'x')), false);
const listed = await app.inject({ method: 'GET', url: '/api/muse/spaces', headers });
assert.ok(
  JSON.parse(listed.body).spaces.some((space: { id: string }) => space.id === 'Research 2026'),
);
await app.close();

const off = await build(async () => undefined);
assert.equal((await create('Later', true, off)).statusCode, 503);
await off.close();
console.log('probe 08 ok');
TS
probe probe.ts
if grep -nE "\b(rm|rmSync|unlink|unlinkSync|rmdir|rename|renameSync|writeFile|writeFileSync)\(" src/server/muse/files.ts src/server/muse/library.ts 2>/dev/null; then
  echo "verify: 本期不可有刪除、改名、覆寫檔案的程式" >&2
  exit 1
fi
if ! git diff --quiet HEAD -- src/server/composition.ts src/server/app.ts; then
  echo "verify: 不可改 composition.ts／app.ts" >&2
  exit 1
fi
pnpm exec tsx --test tests/muse-api.test.ts
no_comments src/server/muse/index.ts src/server/muse/library.ts src/server/muse/paths.ts
no_new_deps
static_checks
