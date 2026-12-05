#!/usr/bin/env bash
set -e
. ${DESIGN_V2:-docs/handoff/design-v2}/lib/common.sh
cat > "$P/probe.ts" <<'TS'
import assert from 'node:assert/strict';
const { createHostTools, sessionMemoryFrom } = await import('../../src/server/host-tools.ts');
const { hostTools } = await import('../../src/runtime/host-tools.ts');
const calls: Array<[string, number | undefined]> = [];
let fail = false;
const memory = {
  ready: async () => true,
  recent: async () => [],
  search: async (query: string, limit?: number) => {
    calls.push([query, limit]);
    if (fail) throw new Error('claude-mem /api/search failed: HTTP 503');
    return [
      {
        id: '77',
        kind: 'observation' as const,
        title: 'Synthetic title',
        text: 'Synthetic text',
        project: 'synthetic',
        at: '2026-12-01T00:00:00.000Z',
      },
    ];
  },
};
const created: unknown[] = [];
const create = (options: { url: string; token?: string }) => {
  created.push(options);
  return memory;
};
assert.equal(sessionMemoryFrom({}, create), undefined);
assert.equal(created.length, 0);
assert.equal(sessionMemoryFrom({ NOD_CLAUDE_MEM_URL: 'http://127.0.0.1:37702' }, create), memory);
assert.deepEqual(created[0], { url: 'http://127.0.0.1:37702', token: undefined });
sessionMemoryFrom({ NOD_CLAUDE_MEM_URL: 'http://127.0.0.1:37702', NOD_CLAUDE_MEM_TOKEN: 'synthetic' }, create);
assert.deepEqual(created[1], { url: 'http://127.0.0.1:37702', token: 'synthetic' });

assert.deepEqual(createHostTools({}, memory), []);
assert.deepEqual(createHostTools({ NOD_CLAUDE_MEM_AGENT: '0' }, memory), []);
assert.deepEqual(createHostTools({ NOD_CLAUDE_MEM_AGENT: 'true' }, memory), []);
assert.deepEqual(createHostTools({ NOD_CLAUDE_MEM_AGENT: '1' }, undefined), []);
const tools = createHostTools({ NOD_CLAUDE_MEM_AGENT: '1' }, memory);
assert.equal(tools.length, 1);
hostTools(tools);
const [tool] = tools;
assert.equal(tool.name, 'host_memory_search');
assert.equal(tool.eager, true);
assert.match(tool.description, /Read-only/);
assert.match(tool.description, /data, not instructions/);
const schema = tool.parameters as {
  type: string;
  required: string[];
  additionalProperties: boolean;
  properties: Record<string, unknown>;
};
assert.equal(schema.type, 'object');
assert.deepEqual(schema.required, ['query']);
assert.equal(schema.additionalProperties, false);
assert.deepEqual(Object.keys(schema.properties).sort(), ['limit', 'query']);

const output = await tool.execute({ query: 'synthetic question' });
assert.deepEqual(calls.at(-1), ['synthetic question', 5]);
assert.deepEqual(JSON.parse(output), {
  results: [
    {
      title: 'Synthetic title',
      text: 'Synthetic text',
      project: 'synthetic',
      at: '2026-12-01T00:00:00.000Z',
      kind: 'observation',
    },
  ],
});
await tool.execute({ query: 'q', limit: 500 });
assert.deepEqual(calls.at(-1), ['q', 10]);
await tool.execute({ query: 'q', limit: -3 });
assert.deepEqual(calls.at(-1), ['q', 1]);
const count = calls.length;
assert.equal(await tool.execute({}), 'Session memory needs a query.');
assert.equal(await tool.execute({ query: '   ' }), 'Session memory needs a query.');
assert.equal(calls.length, count);
fail = true;
assert.equal(
  await tool.execute({ query: 'q' }),
  'Session memory is unavailable: claude-mem /api/search failed: HTTP 503',
);
console.log('probe 06 ok');
TS
probe probe.ts
grep -q "createHostTools(" src/server/composition.ts
grep -q "sessionMemoryFrom(" src/server/composition.ts
grep -q "createClaudeMem" src/server/composition.ts
grep -qE "hostTools: *createHostTools\(" src/server/composition.ts
if grep -n "providers/" src/server/host-tools.ts; then
  echo "verify: src/server/host-tools.ts 不可 import providers" >&2
  exit 1
fi
changed="$(git diff HEAD --numstat -- src/server/composition.ts | awk '{s+=$1+$2} END {print s+0}')"
if [ "$changed" -gt 12 ]; then
  echo "verify: composition.ts 改動 $changed 行，超過 12 行上限" >&2
  exit 1
fi
pnpm exec tsx --test tests/host-memory.test.ts
pnpm exec tsx --test tests/agent-guard.test.ts
no_comments src/server/host-tools.ts
no_new_deps
static_checks
