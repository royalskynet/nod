import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createDefaultAdapters } from '../src/server/composition.ts';

test('NOD_NO_CONTAINERS=1 assembles adapters without the container browser or docker workspace', async () => {
  const adapters = createDefaultAdapters({ NOD_NO_CONTAINERS: '1' });
  assert.equal(adapters.computer.typedLogin, undefined);
  assert.equal(adapters.computer.screenStatus('thread').state, 'unavailable');
  assert.equal(adapters.workspace.available?.(), false);
  assert.throws(
    () =>
      adapters.workspace.open({
        threadId: 'thread',
        workspacePath: '/workspace/thread',
        signal: new AbortController().signal,
      }),
    /NOD_NO_CONTAINERS/,
  );
  await assert.rejects(adapters.computer.act('thread', { action: 'open' }), /NOD_NO_CONTAINERS/);
  await assert.rejects(
    adapters.workspace.readArtifact('thread', 'file.txt', 1024),
    /NOD_NO_CONTAINERS/,
  );
});

test('without NOD_NO_CONTAINERS the docker workspace and container browser are assembled', () => {
  const adapters = createDefaultAdapters({});
  assert.equal(adapters.workspace.available?.(), true);
  assert.equal(typeof adapters.computer.typedLogin, 'function');
});
