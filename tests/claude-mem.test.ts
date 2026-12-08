import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import { createClaudeMem } from '../src/providers/claude-mem/index.ts';
import { sessionMemoryFrom } from '../src/server/host-tools.ts';

async function listen(server: Server) {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address() as AddressInfo;
  return `http://127.0.0.1:${address.port}`;
}

async function close(server: Server) {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
}

function row(id: string, project?: string) {
  return {
    id,
    title: `${id} title`,
    narrative: `${id} text`,
    ...(project === undefined ? {} : { project }),
  };
}

test('claude-mem filters rows to configured projects after fetching maxItems', async () => {
  const requests: Array<{ path: string; query: Record<string, string> }> = [];
  const searchRows = {
    observations: [
      row('observation-in-1', 'alpha'),
      row('observation-in-2', 'alpha'),
      row('observation-out', 'alpha-extra'),
      row('observation-none'),
    ],
    sessions: [
      row('session-in-1', 'alpha'),
      row('session-in-2', 'alpha'),
      row('session-out', 'alpha-extra'),
      row('session-none'),
    ],
    prompts: [
      row('prompt-in-1', 'alpha'),
      row('prompt-in-2', 'alpha'),
      row('prompt-out', 'alpha-extra'),
      row('prompt-none'),
    ],
  };
  const recentRows = [
    row('recent-in-1', 'alpha'),
    row('recent-in-2', 'alpha'),
    row('recent-out', 'alpha-extra'),
    row('recent-none'),
  ];
  const server = createServer((request, response) => {
    const url = new URL(request.url ?? '/', 'http://127.0.0.1');
    requests.push({ path: url.pathname, query: Object.fromEntries(url.searchParams) });
    response.writeHead(200, { 'content-type': 'application/json' });
    if (url.pathname === '/api/search') response.end(JSON.stringify(searchRows));
    else if (url.pathname === '/api/observations')
      response.end(JSON.stringify({ items: recentRows }));
    else response.end('{}');
  });
  try {
    const memory = createClaudeMem({
      url: await listen(server),
      projects: ['alpha'],
      maxItems: 17,
    });

    const limitedSearch = await memory.search('alpha', 3);
    assert.deepEqual(
      limitedSearch.map((item) => item.id),
      ['observation-in-1', 'observation-in-2', 'session-in-1'],
    );
    assert.equal(requests.at(-1)?.query.limit, '17');

    const fullSearch = await memory.search('alpha', 10);
    assert.deepEqual(
      fullSearch.map((item) => item.id),
      [
        'observation-in-1',
        'observation-in-2',
        'session-in-1',
        'session-in-2',
        'prompt-in-1',
        'prompt-in-2',
      ],
    );
    assert.ok(fullSearch.every((item) => item.project === 'alpha'));

    const limitedRecent = await memory.recent(1);
    assert.deepEqual(
      limitedRecent.map((item) => item.id),
      ['recent-in-1'],
    );
    assert.equal(requests.at(-1)?.query.limit, '17');

    const fullRecent = await memory.recent(10);
    assert.deepEqual(
      fullRecent.map((item) => item.id),
      ['recent-in-1', 'recent-in-2'],
    );
    assert.ok(fullRecent.every((item) => item.project === 'alpha'));
  } finally {
    await close(server);
  }
});

test('sessionMemoryFrom requires and parses the project whitelist', () => {
  const memory = {
    ready: async () => true,
    search: async () => [],
    recent: async () => [],
  };
  const calls: Array<{ url: string; token?: string; projects: string[] }> = [];
  const create = (options: { url: string; token?: string; projects: string[] }) => {
    calls.push(options);
    return memory;
  };

  assert.equal(sessionMemoryFrom({}, create), undefined);
  assert.equal(
    sessionMemoryFrom({ NOD_CLAUDE_MEM_URL: 'http://127.0.0.1:37702' }, create),
    undefined,
  );
  assert.equal(
    sessionMemoryFrom(
      {
        NOD_CLAUDE_MEM_URL: 'http://127.0.0.1:37702',
        NOD_CLAUDE_MEM_PROJECTS: ' , ',
      },
      create,
    ),
    undefined,
  );
  assert.equal(calls.length, 0);

  const configured = sessionMemoryFrom(
    {
      NOD_CLAUDE_MEM_URL: 'http://127.0.0.1:37702',
      NOD_CLAUDE_MEM_TOKEN: 'synthetic-token',
      NOD_CLAUDE_MEM_PROJECTS: ' alpha, , beta ',
    },
    create,
  );
  assert.equal(configured, memory);
  assert.deepEqual(calls.at(-1), {
    url: 'http://127.0.0.1:37702',
    token: 'synthetic-token',
    projects: ['alpha', 'beta'],
  });
});
