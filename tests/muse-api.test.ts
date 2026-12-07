import assert from 'node:assert/strict';
import { mkdtemp, mkdir, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import Fastify from 'fastify';
import { registerLocalAccess } from '../src/server/access.ts';
import { registerMuseRoutes, type MuseDeps } from '../src/server/muse/index.ts';
import { memoryMuseCards, writeMuseCard } from '../src/server/muse/cards.ts';

const key = 'synthetic-owner-key-synthetic-owner-key-1234567890';

async function fixture(workspace?: string, deps: Partial<MuseDeps> = {}) {
  const app = Fastify();
  registerLocalAccess(app, 4310, { key, bearer: true });
  registerMuseRoutes(app, { workspace: async () => workspace, ...deps });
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

function authed(
  app: Awaited<ReturnType<typeof fixture>>,
  method: 'GET' | 'PATCH' | 'POST' | 'DELETE',
  path: string,
  body?: unknown,
  auth = true,
) {
  return app.inject({
    method,
    url: path,
    headers: {
      host: '127.0.0.1:4310',
      ...(auth ? { authorization: `Bearer ${key}` } : {}),
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    ...(body === undefined ? {} : { payload: JSON.stringify(body) }),
  });
}

test('muse feed needs the owner key', async () => {
  const app = await fixture(undefined);
  try {
    assert.equal((await authed(app, 'GET', '/api/muse/feed', undefined, false)).statusCode, 401);
  } finally {
    await app.close();
  }
});

test('muse card feedback is owner scoped and dismissed cards are hidden', async () => {
  const cards = memoryMuseCards();
  const own = await cards.insert('owner-a', {
    kind: 'idea',
    title: '自己的卡',
    summary: 'synthetic',
    sources: [],
    provenance: {},
  });
  const other = await cards.insert('owner-b', {
    kind: 'idea',
    title: '別人的卡',
    summary: 'synthetic',
    sources: [],
    provenance: {},
  });
  const app = await fixture(undefined, { ownerId: 'owner-a', cards });
  try {
    const feedback = await authed(app, 'PATCH', `/api/muse/feed/${own.id}`, { feedback: 'up' });
    assert.equal(feedback.statusCode, 200);
    assert.equal(feedback.json().card.feedback, 'up');
    assert.equal(
      (await authed(app, 'PATCH', `/api/muse/feed/${other.id}`, { feedback: 'up' })).statusCode,
      404,
    );
    assert.equal(
      (await authed(app, 'PATCH', `/api/muse/feed/${own.id}`, { state: 'dismissed' })).statusCode,
      200,
    );
    const feed = await authed(app, 'GET', '/api/muse/feed');
    assert.deepEqual(
      feed.json().cards.map((row: { id: string }) => row.id),
      [other.id].filter(() => false),
    );
  } finally {
    await app.close();
  }
});

test('muse_card refuses writes after lease expiry and at the daily cap', async () => {
  const cards = memoryMuseCards();
  const controller = new AbortController();
  const turn = { turnId: crypto.randomUUID(), signal: controller.signal };
  const input = {
    pool: undefined as never,
    cards,
    ownerId: 'owner-a',
    turn,
    dailyCap: 1,
    card: { kind: 'idea', title: '測試', summary: 'synthetic', sources: [], provenance: {} },
  };
  await assert.rejects(
    writeMuseCard({
      ...input,
      lockWrite: async () => {
        throw Object.assign(new Error('This turn is no longer active.'), { statusCode: 409 });
      },
    }),
    /no longer active/,
  );
  await writeMuseCard({ ...input, lockWrite: async (operation) => operation(undefined as never) });
  await assert.rejects(
    writeMuseCard({ ...input, lockWrite: async (operation) => operation(undefined as never) }),
    /上限/,
  );
});
