import assert from 'node:assert/strict';
import { mkdtemp, mkdir, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import Fastify from 'fastify';
import { registerLocalAccess } from '../src/server/access.ts';
import { registerMuseRoutes } from '../src/server/muse/index.ts';

const key = 'synthetic-owner-key-synthetic-owner-key-1234567890';

async function fixture(workspace?: string) {
  const app = Fastify();
  registerLocalAccess(app, 4310, { key, bearer: true });
  registerMuseRoutes(app, { workspace: async () => workspace });
  await app.ready();
  return app;
}

function get(app: Awaited<ReturnType<typeof fixture>>, path: string, auth = true) {
  return app.inject({
    method: 'GET',
    url: path,
    headers: {
      host: '127.0.0.1:4310',
      ...(auth ? { authorization: `Bearer ${key}` } : {}),
    },
  });
}

test('muse api needs the owner key and reports unavailable workspace', async () => {
  const app = await fixture(undefined);
  try {
    assert.equal((await get(app, '/api/muse/spaces', false)).statusCode, 401);
    const response = await get(app, '/api/muse/spaces');
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.json(), { available: false, spaces: [] });
  } finally {
    await app.close();
  }
});

test('muse library hides dotfiles, invalid folders and symlinks', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nod-muse-'));
  await mkdir(join(root, 'real'));
  await mkdir(join(root, '.hidden'));
  await writeFile(join(root, 'real', 'note.md'), 'synthetic');
  await writeFile(join(root, '.hidden', 'secret.md'), 'synthetic');
  await symlink(join(root, 'real'), join(root, 'linked'));
  const app = await fixture(root);
  try {
    const spaces = await get(app, '/api/muse/spaces');
    assert.equal(spaces.statusCode, 200);
    assert.deepEqual(
      spaces.json().spaces.map((space: { id: string }) => space.id),
      ['_root', 'real'],
    );
    const files = await get(app, '/api/muse/library?kind=files');
    assert.deepEqual(
      files.json().files.map((file: { path: string }) => file.path),
      ['note.md'],
    );
    assert.equal((await get(app, '/api/muse/library?space=linked')).statusCode, 404);
    assert.equal((await get(app, '/api/muse/library?space=..%2F..')).statusCode, 400);
  } finally {
    await app.close();
  }
});

test('muse file download is attachment and rejects traversal and symlinks', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nod-muse-'));
  await mkdir(join(root, 'real'));
  await writeFile(join(root, 'real', 'note.md'), 'synthetic');
  await writeFile(join(root, 'outside.txt'), 'synthetic');
  await symlink(join(root, 'outside.txt'), join(root, 'real', 'linked.md'));
  const app = await fixture(root);
  try {
    const ok = await get(app, '/api/muse/library/file?space=real&path=note.md');
    assert.equal(ok.statusCode, 200);
    assert.equal(ok.headers['content-type'], 'application/octet-stream');
    assert.match(String(ok.headers['content-disposition']), /^attachment;/);
    assert.equal(ok.headers['x-content-type-options'], 'nosniff');
    assert.equal(ok.body, 'synthetic');
    assert.equal(
      (await get(app, '/api/muse/library/file?space=real&path=..%2Foutside.txt')).statusCode,
      400,
    );
    assert.equal(
      (await get(app, '/api/muse/library/file?space=real&path=linked.md')).statusCode,
      404,
    );
    assert.equal(
      (await get(app, '/api/muse/library/file?space=_root&path=real%2Fnote.md')).statusCode,
      404,
    );
  } finally {
    await app.close();
  }
});
