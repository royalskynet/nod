import assert from 'node:assert/strict';
import { chmod, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createLadderSearch, LadderUnavailable } from '../src/providers/ladder-search/index.ts';
import { webBackendResult } from '../src/providers/pi/web-backend.ts';

async function fakeCli(script: string) {
  const directory = await mkdtemp(join(tmpdir(), 'nod-host-web-'));
  const command = join(directory, 'ladder-stub.sh');
  await writeFile(command, script);
  await chmod(command, 0o755);
  return {
    command,
    directory,
    argsLog: join(directory, 'args.log'),
    envLog: join(directory, 'env.log'),
    cleanup: () => rm(directory, { recursive: true, force: true }),
  };
}

test('private addresses and option-like inputs are rejected before the child process', async () => {
  const fixture = await fakeCli(`#!/usr/bin/env bash
D="$(cd "$(dirname "$0")" && pwd)"
printf '%s\\n' "$*" >> "$D/args.log"
if [ "$1" = "read" ]; then
  for value in "$@"; do
    case "$value" in
      http*) printf '%s\\t200\\tfixture\\tTitle\\tBody\\n' "$value" ;;
    esac
  done
  exit 0
fi
exit 9
`);
  try {
    const ladder = createLadderSearch({
      command: fixture.command,
      resolve: async (url) => {
        if (['127.0.0.1', '169.254.169.254'].includes(new URL(url).hostname))
          throw new Error('Private network destinations are blocked.');
      },
    });
    const rows = await ladder.read([
      'https://example.com/a',
      'http://127.0.0.1/private',
      'http://169.254.169.254/latest/meta-data',
      '@/etc/passwd',
      'file:///etc/passwd',
      'https://user:pw@example.com/',
      '--from',
    ]);
    assert.equal(rows.length, 7);
    assert.equal(rows[0].status, '200');
    assert.deepEqual(
      rows.slice(1).map((row) => row.status),
      ['REJECTED', 'REJECTED', 'REJECTED', 'REJECTED', 'REJECTED', 'REJECTED'],
    );
    assert.equal(rows[1].body, 'Private network destinations are blocked.');
    assert.equal(
      (await readFile(fixture.argsLog, 'utf8')).trim(),
      'read --max-chars 12000 https://example.com/a',
    );
  } finally {
    await fixture.cleanup();
  }
});

test('child process environment excludes server secrets and uses the ladder allowlist', async () => {
  const fixture = await fakeCli(`#!/usr/bin/env bash
D="$(cd "$(dirname "$0")" && pwd)"
printf '%s\\n' "$*" >> "$D/args.log"
env > "$D/env.log"
printf 'Title\\thttps://example.com/a\\n'
exit 0
`);
  const authToken = process.env.NOD_AUTH_TOKEN;
  const databaseUrl = process.env.DATABASE_URL;
  process.env.NOD_AUTH_TOKEN = 'synthetic-auth-token';
  process.env.DATABASE_URL = 'synthetic-database-url';
  try {
    const ladder = createLadderSearch({ command: fixture.command });
    assert.deepEqual(await ladder.search('synthetic query'), [
      { title: 'Title', url: 'https://example.com/a' },
    ]);
    const environment = await readFile(fixture.envLog, 'utf8');
    assert.equal(environment.includes('synthetic-auth-token'), false);
    assert.equal(environment.includes('synthetic-database-url'), false);
    assert.equal(environment.includes('NOD_AUTH_TOKEN='), false);
    assert.equal(environment.includes('DATABASE_URL='), false);
    assert.ok(environment.includes('LADDER_NO_CDP=1'));
    assert.ok(environment.includes('CAMOFOX_URL=http://127.0.0.1:9'));
  } finally {
    if (authToken === undefined) delete process.env.NOD_AUTH_TOKEN;
    else process.env.NOD_AUTH_TOKEN = authToken;
    if (databaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = databaseUrl;
    await fixture.cleanup();
  }
});

test('errors preserve stderr causes while redacting environment values and paths', async () => {
  const fixture = await fakeCli(`#!/usr/bin/env bash
case "$4" in
  unavailable)
    printf 'backend=fixture-unavailable token=%s trailing\n' "$TINYFISH_API_KEY" >&2
    exit 3
    ;;
  homeleak) printf 'backend=fixture-home home=%s trailing\n' "$HOME" >&2; exit 9 ;;
  cwdleak) printf 'backend=fixture-cwd cwd=%s trailing\n' "$PWD" >&2; exit 9 ;;
  tmpleak) printf 'backend=fixture-tmp tmp=%s trailing\n' "$TMPDIR" >&2; exit 9 ;;
  certleak) printf 'backend=fixture-cert cert=%s trailing\n' "$SSL_CERT_FILE" >&2; exit 9 ;;
  cafileleak) printf 'backend=fixture-ca ca=%s trailing\n' "$REQUESTS_CA_BUNDLE" >&2; exit 9 ;;
  langleak) printf 'backend=fixture-lang lang=%s trailing\n' "$LANG" >&2; exit 9 ;;
  pathvalueleak) printf 'backend=fixture-pathvalue path=%s trailing\n' "$PATH" >&2; exit 9 ;;
  pathleak) printf 'backend=fixture-path opening /tmp/a b/c.txt trailing\n' >&2; exit 9 ;;
  spacepathleak) printf 'backend=fixture-spacepath opening / private/a b/c.txt trailing\n' >&2; exit 9 ;;
  concatpathleak) printf 'backend=fixture-concatpath EACCES/private/synthetic folder/report.txt trailing\n' >&2; exit 9 ;;
esac
printf 'backend=fixture-failure token=%s trailing\n' "$JINA_API_KEY" >&2
exit 9
`);
  const saved = {
    HOME: process.env.HOME,
    TMPDIR: process.env.TMPDIR,
    SSL_CERT_FILE: process.env.SSL_CERT_FILE,
    REQUESTS_CA_BUNDLE: process.env.REQUESTS_CA_BUNDLE,
    JINA_API_KEY: process.env.JINA_API_KEY,
    TINYFISH_API_KEY: process.env.TINYFISH_API_KEY,
    LANG: process.env.LANG,
  };
  const sentinels = [
    '/synthetic/home-value',
    '/synthetic/tmpdir-value',
    '/synthetic/ssl-cert-value',
    '/synthetic/ca-bundle-value',
    'synthetic-jina/key with space',
    'synthetic-tinyfish-key',
    'synthetic-lang-value',
  ];
  process.env.HOME = sentinels[0];
  process.env.TMPDIR = sentinels[1];
  process.env.SSL_CERT_FILE = sentinels[2];
  process.env.REQUESTS_CA_BUNDLE = sentinels[3];
  process.env.JINA_API_KEY = sentinels[4];
  process.env.TINYFISH_API_KEY = sentinels[5];
  process.env.LANG = sentinels[6];
  try {
    const ladder = createLadderSearch({ command: fixture.command });
    const errorFor = async (query: string) =>
      await ladder.search(query).then(
        () => undefined,
        (error: unknown) => error as Error,
      );
    const failure = await errorFor('leak');
    assert.ok(failure instanceof Error);
    assert.ok(failure.message.startsWith('ladder-search exited with code 9: '));
    assert.ok(failure.message.includes('backend=fixture-failure'));
    assert.ok(failure.message.includes('token='));
    assert.ok(failure.message.includes('[redacted]'));
    assert.equal(failure.message.includes(sentinels[4]), false);
    assert.equal(failure.message.includes('key with space'), false);
    assert.equal(failure.message.includes('trailing'), false);
    const environmentCases: Array<[string, string, string | undefined]> = [
      ['homeleak', 'backend=fixture-home', sentinels[0]],
      ['cwdleak', 'backend=fixture-cwd', process.cwd()],
      ['tmpleak', 'backend=fixture-tmp', sentinels[1]],
      ['certleak', 'backend=fixture-cert', sentinels[2]],
      ['cafileleak', 'backend=fixture-ca', sentinels[3]],
      ['langleak', 'backend=fixture-lang', sentinels[6]],
      ['pathvalueleak', 'backend=fixture-pathvalue', process.env.PATH],
    ];
    for (const [query, cause, secret] of environmentCases) {
      const error = await errorFor(query);
      assert.ok(error instanceof Error);
      assert.ok(error.message.includes(cause));
      assert.equal(error.message.includes('trailing'), false);
      if (secret) assert.equal(error.message.includes(secret), false);
    }
    const pathFailure = await errorFor('pathleak');
    assert.ok(pathFailure instanceof Error);
    assert.ok(pathFailure.message.includes('backend=fixture-path'));
    assert.ok(pathFailure.message.includes('opening'));
    assert.equal(pathFailure.message.includes('a b'), false);
    assert.equal(pathFailure.message.includes('c.txt'), false);
    assert.equal(pathFailure.message.includes('trailing'), false);
    const spacePathFailure = await errorFor('spacepathleak');
    assert.ok(spacePathFailure instanceof Error);
    assert.ok(spacePathFailure.message.includes('backend=fixture-spacepath'));
    assert.ok(spacePathFailure.message.includes('opening'));
    assert.equal(spacePathFailure.message.includes('/ private/a b/c.txt'), false);
    assert.equal(spacePathFailure.message.includes('trailing'), false);
    const concatPathFailure = await errorFor('concatpathleak');
    assert.ok(concatPathFailure instanceof Error);
    assert.ok(concatPathFailure.message.includes('backend=fixture-concatpath'));
    assert.equal(concatPathFailure.message.includes('/private/synthetic folder/report.txt'), false);
    assert.equal(concatPathFailure.message.includes('trailing'), false);
    const unavailable = await errorFor('unavailable');
    assert.ok(unavailable instanceof LadderUnavailable);
    assert.ok(unavailable.message.startsWith('ladder-search unavailable: '));
    assert.ok(unavailable.message.includes('backend=fixture-unavailable'));
    assert.ok(unavailable.message.includes('token='));
    assert.ok(unavailable.message.includes('[redacted]'));
    assert.equal(unavailable.message.includes(sentinels[5]), false);
    assert.equal(unavailable.message.includes('trailing'), false);
  } finally {
    for (const [name, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    await fixture.cleanup();
  }
});

test('startup errors redact command and environment paths while preserving the cause', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'nod-host-web-missing-'));
  const command = join(directory, 'missing ladder');
  const savedHome = process.env.HOME;
  process.env.HOME = directory;
  try {
    const ladder = createLadderSearch({ command });
    const failure = await ladder.search('synthetic query').then(
      () => undefined,
      (error: unknown) => error as Error,
    );
    assert.ok(failure instanceof Error);
    assert.ok(failure.message.startsWith('ladder-search failed to start: '));
    assert.ok(failure.message.includes('ENOENT'));
    assert.equal(failure.message.includes(command), false);
    assert.equal(failure.message.includes(directory), false);
  } finally {
    if (savedHome === undefined) delete process.env.HOME;
    else process.env.HOME = savedHome;
    await rm(directory, { recursive: true, force: true });
  }
});

test('web backend result falls back when the ladder backend throws', async () => {
  const backend = {
    search: async () => {
      throw new Error('synthetic failure');
    },
    read: async () => {
      throw new Error('synthetic failure');
    },
  };
  assert.equal(await webBackendResult('web_search', { query: 'synthetic' }, backend), undefined);
  assert.equal(
    await webBackendResult('fetch_content', { url: 'https://example.com/a' }, backend),
    undefined,
  );
});

test('web backend result ignores tools outside web search and content fetch', async () => {
  let calls = 0;
  const backend = {
    search: async () => {
      calls += 1;
      return [];
    },
    read: async () => {
      calls += 1;
      return [];
    },
  };
  assert.equal(
    await webBackendResult('get_search_content', { query: 'synthetic' }, backend),
    undefined,
  );
  assert.equal(await webBackendResult('code_search', { query: 'synthetic' }, backend), undefined);
  assert.equal(calls, 0);
});

test('web backend result rejects single and plural fields with swapped shapes', async () => {
  let calls = 0;
  const backend = {
    search: async () => {
      calls += 1;
      return [];
    },
    read: async () => {
      calls += 1;
      return [];
    },
  };
  assert.equal(await webBackendResult('web_search', { query: ['alpha'] }, backend), undefined);
  assert.equal(await webBackendResult('web_search', { queries: 'alpha' }, backend), undefined);
  assert.equal(
    await webBackendResult('fetch_content', { url: ['https://example.com/a'] }, backend),
    undefined,
  );
  assert.equal(
    await webBackendResult('fetch_content', { urls: 'https://example.com/a' }, backend),
    undefined,
  );
  assert.equal(calls, 0);
});
