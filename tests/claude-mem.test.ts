import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import { createClaudeMem } from '../src/providers/claude-mem/index.ts';
import { createHostTools, sessionMemoryFrom } from '../src/server/host-tools.ts';

async function listen(server: Server) {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

async function close(server: Server) {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
}

test('claude-mem client rejects unsafe URLs', () => {
  for (const url of [
    'https://127.0.0.1:37702',
    'http://10.0.0.5:37702',
    'http://127.0.0.1.evil.test:37702',
    'http://user:pw@127.0.0.1:37702',
    'not a url',
  ])
    assert.throws(() => createClaudeMem({ url, projects: ['alpha'] }));
  for (const url of ['http://127.0.0.1:37702', 'http://localhost:37702', 'http://[::1]:37702/'])
    assert.doesNotThrow(() => createClaudeMem({ url, projects: ['alpha'] }));
});

test('claude-mem search filters projects and normalizes rows', async () => {
  const requests: Array<{ path: string; query: Record<string, string>; authorization?: string }> =
    [];
  const server = createServer((request, response) => {
    const url = new URL(request.url ?? '/', 'http://127.0.0.1');
    requests.push({
      path: url.pathname,
      query: Object.fromEntries(url.searchParams),
      authorization: request.headers.authorization,
    });
    response.writeHead(200, { 'content-type': 'application/json' });
    response.end(
      JSON.stringify({
        observations: [
          {
            id: 1,
            title: 'Observation',
            narrative: 'N'.repeat(700),
            project: 'alpha',
            created_at_epoch: 1764892800000,
          },
          { id: 9, title: 'Outside', narrative: 'SYNTHETIC-OUT', project: 'beta' },
        ],
        sessions: [
          { id: 2, request: 'Session', learned: 'Learned', project: 'alpha' },
          { id: 8, request: 'No project', learned: 'SYNTHETIC-NONE' },
        ],
        prompts: [{ id: 3, prompt_text: 'Prompt', project: 'alpha' }],
      }),
    );
  });
  try {
    const memory = createClaudeMem({
      url: await listen(server),
      token: 'synthetic-token',
      projects: ['alpha'],
    });
    const items = await memory.search('  alpha  ', 99);
    assert.deepEqual(requests.at(-1), {
      path: '/api/search',
      query: { query: 'alpha', limit: '20', format: 'json' },
      authorization: 'Bearer synthetic-token',
    });
    assert.deepEqual(
      items.map((item) => [item.id, item.kind, item.project]),
      [
        ['1', 'observation', 'alpha'],
        ['2', 'session', 'alpha'],
        ['3', 'prompt', 'alpha'],
      ],
    );
    assert.equal(items[0].title, 'Observation');
    assert.equal(items[0].text.length, 600);
    assert.equal(items[0].at, new Date(1764892800000).toISOString());
    assert.equal(items[1].text, 'Learned');
    assert.equal(items[2].title, 'Prompt');
    assert.ok(!JSON.stringify(items).includes('SYNTHETIC-'));
    const count = requests.length;
    assert.deepEqual(await memory.search('   '), []);
    assert.equal(requests.length, count);
  } finally {
    await close(server);
  }
});

test('claude-mem errors do not expose response bodies or queries', async () => {
  const server = createServer((request, response) => {
    const url = new URL(request.url ?? '/', 'http://127.0.0.1');
    if (url.searchParams.get('query') === 'bad-json') {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end('SYNTHETIC-PRIVATE-BODY not json');
      return;
    }
    response.writeHead(500, { 'content-type': 'application/json' });
    response.end('SYNTHETIC-PRIVATE-BODY');
  });
  try {
    const memory = createClaudeMem({ url: await listen(server), projects: ['alpha'] });
    for (const query of ['private-query', 'bad-json']) {
      const failure = await memory.search(query).then(
        () => undefined,
        (error: unknown) => error as Error,
      );
      assert.ok(failure instanceof Error);
      assert.equal(failure.message.includes('SYNTHETIC-PRIVATE-BODY'), false);
      assert.equal(failure.message.includes(query), false);
      assert.ok(failure.message.includes('/api/search'));
    }
  } finally {
    await close(server);
  }
});

test('host memory tool follows the agent switch and degrades unavailable memory', async () => {
  assert.equal(sessionMemoryFrom({}, createClaudeMem), undefined);
  const memory = {
    search: async () => {
      throw new Error('claude-mem /api/search failed: HTTP 500');
    },
  };
  assert.deepEqual(createHostTools({}, memory), []);
  const [tool] = createHostTools({ NOD_CLAUDE_MEM_AGENT: '1' }, memory);
  assert.equal(tool.name, 'host_memory_search');
  assert.equal(await tool.execute({}), 'Session memory needs a query.');
  assert.equal(
    await tool.execute({ query: 'synthetic' }),
    'Session memory is unavailable: claude-mem /api/search failed: HTTP 500',
  );
});
