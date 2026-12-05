#!/usr/bin/env bash
set -e
. ${DESIGN_V2:-docs/handoff/design-v2}/lib/common.sh
cat > "$P/probe.ts" <<'TS'
import assert from 'node:assert/strict';
const { hostTools, isHostTool } = await import('../../src/runtime/host-tools.ts');
assert.equal(isHostTool('host_memory_search'), true);
assert.equal(isHostTool('web_search'), false);
assert.equal(isHostTool('mcp__host_x'), false);
assert.equal(isHostTool('host_'), false);
assert.equal(isHostTool('host_Upper'), false);
assert.equal(isHostTool(`host_${'a'.repeat(41)}`), false);
const tool = (name: string) => ({
  name,
  description: 'synthetic',
  parameters: { type: 'object', properties: {} },
  execute: async () => 'synthetic',
});
const checked = hostTools([tool('host_a'), tool('host_b')]);
assert.deepEqual(checked.map((entry: { name: string }) => entry.name), ['host_a', 'host_b']);
assert.deepEqual(hostTools([]), []);
assert.throws(() => hostTools([tool('memory')]), /memory/);
assert.throws(() => hostTools([tool('host_a'), tool('host_a')]), /host_a/);
console.log('probe 04 ok');
TS
probe probe.ts
grep -q "isHostTool(name)" src/runtime/index.ts
grep -qE "eager: *tool\.eager|eager: *[a-zA-Z]+\.eager" src/runtime/index.ts
grep -qE "hostTools\??:" src/runtime/index.ts
grep -q "hostTools(dependencies.hostTools" src/runtime/index.ts
changed="$(git diff HEAD --numstat -- src/runtime/index.ts | awk '{s+=$1+$2} END {print s+0}')"
if [ "$changed" -gt 25 ]; then
  echo "verify: src/runtime/index.ts 改動 $changed 行，超過 25 行上限" >&2
  exit 1
fi
if ! git diff --quiet HEAD -- src/runtime/tools.ts; then
  echo "verify: 不可改 src/runtime/tools.ts" >&2
  exit 1
fi
pnpm exec tsx --test tests/agent-guard.test.ts
no_comments src/ports/host-tools.ts src/runtime/host-tools.ts
no_new_deps
static_checks
