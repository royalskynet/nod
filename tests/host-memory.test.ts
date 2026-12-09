import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import { createClaudeMem } from '../src/providers/claude-mem/index.ts';

async function listen(server: Server) {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address() as AddressInfo;
  return `http://127.0.0.1:${address.port}`;
}

async function close(server: Server) {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
}

test('claude-mem client rejects non-loopback and credentialed URLs', () => {
  for (const url of [
    'https://127.0.0.1:37702',
    'http://10.0.0.5:37702',
    'http://127.0.0.1.evil.test:37702',
    'http://user:pw@127.0.0.1:37702',
    'not a url',
  ])
    assert.throws(() => createClaudeMem({ url, projects: ['synthetic-project'] }));
  assert.doesNotThrow(() =>
    createClaudeMem({ url: 'http://127.0.0.1:37702', projects: ['synthetic-project'] }),
  );
  assert.doesNotThrow(() =>
    createClaudeMem({ url: 'http://localhost:37702', projects: ['synthetic-project'] }),
  );
  assert.doesNotThrow(() =>
    createClaudeMem({ url: 'http://[::1]:37702/', projects: ['synthetic-project'] }),
  );
});

test('claude-mem search sends json format and normalizes synthetic memory rows', async () => {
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
            title: 'Synthetic observation',
            narrative: 'N'.repeat(700),
            project: 'synthetic-project',
            created_at_epoch: 1764892800000,
          },
        ],
        sessions: [
          {
            id: 2,
            request: 'Synthetic session',
            learned: 'Synthetic learned',
            project: 'synthetic-project',
          },
        ],
        prompts: [{ id: 3, prompt_text: 'Synthetic prompt', project: 'synthetic-project' }],
      }),
    );
  });
  try {
    const memory = createClaudeMem({
      url: await listen(server),
      token: 'synthetic-token',
      projects: ['synthetic-project'],
      maxItems: 20,
    });
    const items = await memory.search('  alpha  ', 99);
    assert.deepEqual(requests.at(-1), {
      path: '/api/search',
      query: { query: 'alpha', limit: '20', format: 'json' },
      authorization: 'Bearer synthetic-token',
    });
    assert.equal(items.length, 3);
    assert.equal(items[0].text.length, 600);
    assert.deepEqual(
      { ...items[0], text: items[0].text.length },
      {
        id: '1',
        kind: 'observation',
        title: 'Synthetic observation',
        text: 600,
        project: 'synthetic-project',
        at: new Date(1764892800000).toISOString(),
      },
    );
    assert.deepEqual(items[1], {
      id: '2',
      kind: 'session',
      title: 'Synthetic session',
      text: 'Synthetic learned',
      project: 'synthetic-project',
    });
    assert.deepEqual(items[2], {
      id: '3',
      kind: 'prompt',
      title: 'Synthetic prompt',
      text: 'Synthetic prompt',
      project: 'synthetic-project',
    });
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
    const memory = createClaudeMem({ url: await listen(server), projects: ['synthetic-project'] });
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

test('claude-mem recent accepts items, observations, and array response shapes', async () => {
  const server = createServer((request, response) => {
    const url = new URL(request.url ?? '/', 'http://127.0.0.1');
    const limit = url.searchParams.get('limit');
    const rows = [
      {
        id: 1,
        title: 'Synthetic recent',
        narrative: 'Synthetic narrative',
        project: 'synthetic-project',
        created_at: '2026-12-02T00:00:00.000Z',
      },
      'not an object',
      { title: 'missing id' },
    ];
    response.writeHead(200, { 'content-type': 'application/json' });
    if (limit === '1') response.end(JSON.stringify({ items: rows, hasMore: false }));
    else if (limit === '2') response.end(JSON.stringify({ observations: rows }));
    else response.end(JSON.stringify(rows));
  });
  try {
    const memory = createClaudeMem({ url: await listen(server), projects: ['synthetic-project'] });
    const expected = [
      {
        id: '1',
        kind: 'observation',
        title: 'Synthetic recent',
        text: 'Synthetic narrative',
        project: 'synthetic-project',
        at: '2026-12-02T00:00:00.000Z',
      },
    ];
    assert.deepEqual(await memory.recent(1), expected);
    assert.deepEqual(await memory.recent(2), expected);
    assert.deepEqual(await memory.recent(3), expected);
  } finally {
    await close(server);
  }
});

test('claude-mem readiness is true only for HTTP 200', async () => {
  let status = 200;
  const server = createServer((_request, response) => {
    response.writeHead(status, { 'content-type': 'application/json' });
    response.end('{}');
  });
  try {
    const memory = createClaudeMem({ url: await listen(server), projects: ['synthetic-project'] });
    assert.equal(await memory.ready(), true);
    status = 202;
    assert.equal(await memory.ready(), false);
  } finally {
    await close(server);
  }
});

test('claude-mem ignores out-of-range epoch dates', async () => {
  const server = createServer((_request, response) => {
    response.writeHead(200, { 'content-type': 'application/json' });
    response.end(
      JSON.stringify({
        items: [
          {
            id: 1,
            title: 'Synthetic',
            narrative: 'text',
            project: 'synthetic-project',
            created_at_epoch: 1e20,
          },
        ],
      }),
    );
  });
  try {
    const memory = createClaudeMem({ url: await listen(server), projects: ['synthetic-project'] });
    assert.deepEqual(await memory.recent(1), [
      {
        id: '1',
        kind: 'observation',
        title: 'Synthetic',
        text: 'text',
        project: 'synthetic-project',
      },
    ]);
  } finally {
    await close(server);
  }
});

test('host memory tool follows the agent switch and degrades unavailable memory', async () => {
  const { createHostTools, sessionMemoryFrom } = await import('../src/server/host-tools.ts');
  assert.equal(sessionMemoryFrom({}, createClaudeMem), undefined);
  const memory = {
    ready: async () => true,
    search: async () => {
      throw new Error('claude-mem /api/search failed: HTTP 500');
    },
    recent: async () => [],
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

test('host memory tool gives Pi only scrubbed notes and fails closed', async () => {
  const { createHostTools } = await import('../src/server/host-tools.ts');
  const { createPiiScrub } = await import('../src/providers/pii-scrub/index.ts');
  assert.throws(() => createPiiScrub({ url: 'http://10.0.0.5:4102' }));
  const memory = {
    ready: async () => true,
    search: async () => [
      {
        id: '1',
        kind: 'observation' as const,
        title: 'Mail SYNTHETIC-PERSON',
        text: 'Reach SYNTHETIC-PERSON at synthetic@example.test',
        project: 'synthetic-project',
      },
    ],
    recent: async () => [],
  };
  let status = 200;
  let shape: 'ok' | 'short' = 'ok';
  const received: string[][] = [];
  const server = createServer((request, response) => {
    let raw = '';
    request.on('data', (chunk) => (raw += chunk));
    request.on('end', () => {
      const texts = (JSON.parse(raw) as { texts: string[] }).texts;
      received.push(texts);
      response.writeHead(status, { 'content-type': 'application/json' });
      response.end(
        JSON.stringify({
          texts:
            shape === 'short'
              ? []
              : texts.map((text) =>
                  text
                    .replaceAll('SYNTHETIC-PERSON', '<PERSON_1>')
                    .replaceAll('synthetic@example.test', '<EMAIL_ADDRESS_1>'),
                ),
          mapping: { '<PERSON_1>': 'SYNTHETIC-PERSON' },
        }),
      );
    });
  });
  try {
    const env = { NOD_CLAUDE_MEM_AGENT: '1', NOD_CLAUDE_MEM_SCRUB_URL: await listen(server) };
    assert.throws(() => createHostTools(env, memory));
    const [tool] = createHostTools(env, memory, createPiiScrub);
    const output = await tool.execute({ query: 'synthetic' });
    assert.deepEqual(
      received.map((texts) => texts.length),
      [2],
    );
    assert.deepEqual(JSON.parse(output), {
      results: [
        {
          title: 'Mail <PERSON_1>',
          text: 'Reach <PERSON_1> at <EMAIL_ADDRESS_1>',
          project: 'synthetic-project',
          kind: 'observation',
        },
      ],
    });
    assert.equal(output.includes('SYNTHETIC-PERSON'), false);
    for (const failure of ['status', 'shape'] as const) {
      status = failure === 'status' ? 503 : 200;
      shape = failure === 'shape' ? 'short' : 'ok';
      const failed = await tool.execute({ query: 'synthetic' });
      assert.ok(failed.startsWith('Session memory is unavailable: PII scrub'));
      assert.equal(failed.includes('SYNTHETIC-PERSON'), false);
      assert.equal(failed.includes('synthetic@example.test'), false);
    }
  } finally {
    await close(server);
  }
});
