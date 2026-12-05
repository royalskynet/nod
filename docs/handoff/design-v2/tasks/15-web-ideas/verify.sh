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

const { MuseIdeasPage } = await import('../../src/web/muse/feed/ideas-page.tsx');
const ideas = store('ideas');
let dom = await renderDom(createElement(MuseIdeasPage, { load: ideas.load }));
await dom.settle();
assert.ok(dom.one('muse-ideas-list'));
assert.ok(dom.one('muse-ideas-none'));
await dom.type(dom.one('muse-idea-input'), 'Synthetic <b>idea</b>');
await dom.submit(dom.one('muse-idea-form'));
assert.deepEqual(ideas.calls.find((call) => call.method === 'POST'), {
  path: '/api/muse/ideas',
  method: 'POST',
  body: { title: 'Synthetic <b>idea</b>' },
});
assert.equal(dom.all('muse-idea-row').length, 1);
assert.ok(dom.all('muse-idea-row')[0].textContent!.includes('Synthetic <b>idea</b>'), '標題要以純文字顯示');
assert.equal(dom.all('muse-idea-row')[0].querySelector('b'), null);
await dom.click(dom.one('muse-idea-delete'));
assert.equal(ideas.calls.at(-2)!.method === 'DELETE' || ideas.calls.at(-1)!.method === 'DELETE', true);
assert.ok(ideas.calls.some((call) => call.method === 'DELETE' && call.path === '/api/muse/ideas/ideas-1'));
assert.equal(dom.all('muse-idea-row').length, 0);
await dom.done();
const groupedIdeas = store('ideas');
const stamp = { detail: '', createdAt: '2026-12-05T00:00:00.000Z', updatedAt: '2026-12-05T00:00:00.000Z' };
groupedIdeas.state.items = [
  { id: 'a', title: 'Grouped A', group: 'Productivity', ...stamp },
  { id: 'b', title: 'Loose B', group: '', ...stamp },
  { id: 'c', title: 'Grouped C', group: 'Health', ...stamp },
  { id: 'd', title: 'Grouped D', group: 'Productivity', ...stamp },
] as never;
dom = await renderDom(createElement(MuseIdeasPage, { load: groupedIdeas.load }));
await dom.settle();
assert.deepEqual(dom.all('muse-idea-group').map((node) => node.textContent), ['Productivity', 'Health']);
assert.deepEqual(
  [...dom.document.querySelectorAll('[data-testid="muse-idea-group"],[data-testid="muse-idea-row"]')].map((node) =>
    node.getAttribute('data-testid') === 'muse-idea-group' ? `#${node.textContent}` : ['Loose B', 'Grouped A', 'Grouped C', 'Grouped D'].find((title) => node.textContent!.includes(title)),
  ),
  ['Loose B', '#Productivity', 'Grouped A', 'Grouped D', '#Health', 'Grouped C'],
);
await dom.done();
const brokenIdeas = store('ideas');
brokenIdeas.state.invalid = true;
dom = await renderDom(createElement(MuseIdeasPage, { load: brokenIdeas.load }));
await dom.settle();
assert.ok(dom.one('muse-ideas-invalid')!.textContent!.includes('muse/ideas.json'));
assert.equal(dom.one('muse-idea-form'), null);
await dom.done();

const { MuseCenter } = await import('../../src/web/muse/wiring.tsx');
dom = await renderDom(createElement(MuseCenter, { path: '/ideas', chat: null, workspaceMain: null }));
await dom.settle(200);
assert.equal(dom.one('muse-page-title')?.textContent, 'Ideas', '頁面大標題');
assert.ok(dom.one('muse-ideas-list'));
assert.ok(dom.one('muse-ideas-error') || dom.one('muse-ideas-loading') || dom.one('muse-idea-form'), '/ideas 預設要渲染 MuseIdeasPage');
await dom.done();
console.log('probe web ideas ok');
TS
probe probe.ts
muse_regression
no_comments src/web/muse/feed/ideas-page.tsx
if grep -n "dangerouslySetInnerHTML" src/web/muse/feed/ideas-page.tsx; then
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
