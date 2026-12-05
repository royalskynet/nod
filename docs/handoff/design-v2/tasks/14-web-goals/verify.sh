#!/usr/bin/env bash
set -e
. ${DESIGN_V2:-docs/handoff/design-v2}/lib/common.sh
cat > "$P/probe.ts" <<'TS'
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { hookAssetImports, renderDom } from './dom-probe.ts';
hookAssetImports();
type Item = { id: string; title: string; detail: string; done?: boolean; createdAt: string; updatedAt: string };
const store = (kind: 'goals' | 'ideas') => {
  const state = { items: [] as Item[], available: true, invalid: false, failWrites: false, failReads: false };
  const calls: Array<{ path: string; method: string; body?: unknown }> = [];
  let next = 1;
  const load = async <T,>(path: string, options: RequestInit = {}): Promise<T> => {
    const method = options.method ?? 'GET';
    const body = typeof options.body === 'string' ? JSON.parse(options.body) : undefined;
    calls.push({ path, method, body });
    const base = `/api/muse/${kind}`;
    if (method === 'GET') {
      if (state.failReads) throw new Error(`Synthetic ${kind} read failure`);
      return { available: state.available, invalid: state.invalid, [kind]: state.items.map((item) => ({ ...item })) } as T;
    }
    if (state.failWrites) throw new Error(`Synthetic ${kind} write failure`);
    if (method === 'POST' && path === base) {
      const item: Item = {
        id: `${kind}-${next++}`,
        title: body.title,
        detail: '',
        ...(kind === 'goals' ? { done: false } : {}),
        createdAt: '2026-12-05T00:00:00.000Z',
        updatedAt: '2026-12-05T00:00:00.000Z',
      };
      state.items.push(item);
      return { [kind === 'goals' ? 'goal' : 'idea']: item } as T;
    }
    const id = decodeURIComponent(path.slice(base.length + 1));
    const found = state.items.find((item) => item.id === id);
    if (!found) throw new Error('Not found');
    if (method === 'PATCH') {
      Object.assign(found, body);
      return { goal: found } as T;
    }
    if (method === 'DELETE') {
      state.items = state.items.filter((item) => item.id !== id);
      return undefined as T;
    }
    throw new Error(`unexpected ${method} ${path}`);
  };
  return { state, calls, load };
};

const { MuseGoalsPage } = await import('../../src/web/muse/goals/goals-page.tsx');
const goals = store('goals');
let dom = await renderDom(createElement(MuseGoalsPage, { load: goals.load }));
await dom.settle();
assert.ok(dom.one('muse-empty-goals'));
assert.ok(dom.one('muse-goals-none'));
assert.equal(dom.all('muse-goal-row').length, 0);
await dom.type(dom.one('muse-goal-input'), '   ');
await dom.submit(dom.one('muse-goal-form'));
assert.equal(goals.calls.filter((call) => call.method === 'POST').length, 0, '空白標題不可送出');
await dom.type(dom.one('muse-goal-input'), '  Synthetic goal one  ');
await dom.submit(dom.one('muse-goal-form'));
assert.deepEqual(goals.calls.find((call) => call.method === 'POST'), {
  path: '/api/muse/goals',
  method: 'POST',
  body: { title: 'Synthetic goal one' },
});
assert.equal(dom.all('muse-goal-row').length, 1);
assert.ok(dom.all('muse-goal-row')[0].textContent!.includes('Synthetic goal one'));
assert.equal((dom.one('muse-goal-input') as HTMLInputElement).value, '');
assert.equal(dom.one('muse-goals-none'), null);
await dom.type(dom.one('muse-goal-input'), 'Synthetic goal two');
await dom.submit(dom.one('muse-goal-form'));
assert.equal(dom.all('muse-goal-row').length, 2);
assert.equal((dom.all('muse-goal-done')[0] as HTMLInputElement).checked, false);
await dom.click(dom.all('muse-goal-done')[0]);
assert.deepEqual(goals.calls.find((call) => call.method === 'PATCH'), {
  path: '/api/muse/goals/goals-1',
  method: 'PATCH',
  body: { done: true },
});
const section = (name: string) => dom.document.querySelector(`[data-testid="muse-goals-section"][data-section="${name}"]`);
assert.ok(section('tracking')!.textContent!.includes('Tracking'));
assert.ok(section('tracking')!.textContent!.includes('Synthetic goal two'));
assert.equal(section('tracking')!.textContent!.includes('Synthetic goal one'), false);
assert.ok(section('done')!.textContent!.includes('Synthetic goal one'));
assert.equal((section('done')!.querySelector('[data-testid="muse-goal-done"]') as HTMLInputElement).checked, true);
assert.equal((section('tracking')!.querySelector('[data-testid="muse-goal-done"]') as HTMLInputElement).checked, false);
await dom.click(section('tracking')!.querySelector('[data-testid="muse-goal-delete"]'));
assert.equal(section('tracking'), null, '沒有目標的區段不渲染');
assert.deepEqual(goals.calls.find((call) => call.method === 'DELETE'), {
  path: '/api/muse/goals/goals-2',
  method: 'DELETE',
  body: undefined,
});
assert.equal(dom.all('muse-goal-row').length, 1);
goals.state.failWrites = true;
await dom.type(dom.one('muse-goal-input'), 'Will fail');
await dom.submit(dom.one('muse-goal-form'));
assert.ok(dom.one('muse-goals-error')!.textContent!.includes('Synthetic goals write failure'));
assert.equal(dom.all('muse-goal-row').length, 1);
await dom.done();

for (const [patch, testid, text] of [
  [{ available: false }, 'muse-goals-unavailable', ''],
  [{ invalid: true }, 'muse-goals-invalid', 'muse/goals.json'],
  [{ failReads: true }, 'muse-goals-error', 'Synthetic goals read failure'],
] as const) {
  const scenario = store('goals');
  Object.assign(scenario.state, patch);
  dom = await renderDom(createElement(MuseGoalsPage, { load: scenario.load }));
  await dom.settle();
  assert.ok(dom.one(testid), testid);
  assert.ok(dom.one(testid)!.textContent!.includes(text), testid);
  if (testid !== 'muse-goals-error') assert.equal(dom.one('muse-goal-form'), null, `${testid} 不顯示表單`);
  assert.equal(dom.one('muse-goals-none'), null);
  await dom.done();
}

const { MuseCenter } = await import('../../src/web/muse/wiring.tsx');
dom = await renderDom(createElement(MuseCenter, { path: '/goals', chat: null, workspaceMain: null }));
await dom.settle(200);
assert.equal(dom.one('muse-page-title')?.textContent, 'Goals', '頁面大標題');
assert.ok(dom.one('muse-empty-goals'));
assert.ok(dom.one('muse-goals-error') || dom.one('muse-goals-loading') || dom.one('muse-goal-form'), '/goals 預設要渲染 MuseGoalsPage');
await dom.done();
dom = await renderDom(
  createElement(MuseCenter, {
    path: '/goals',
    chat: null,
    workspaceMain: null,
    goalRows: [{ id: 'legacy', title: 'Legacy row', detail: 'kept' }],
  }),
);
assert.ok(dom.document.body.textContent!.includes('Legacy row'));
assert.equal(dom.one('muse-goal-form'), null);
await dom.done();
console.log('probe web goals ok');
TS
probe probe.ts
muse_regression
no_comments src/web/muse/goals/goals-page.tsx
if grep -n "dangerouslySetInnerHTML" src/web/muse/goals/goals-page.tsx; then
  echo "verify: 不可用 dangerouslySetInnerHTML" >&2
  exit 1
fi
if ! git diff --quiet HEAD -- src/web/muse/data.ts; then
  echo "verify: 不可改 src/web/muse/data.ts" >&2
  exit 1
fi
no_width_media
no_new_deps
static_checks
