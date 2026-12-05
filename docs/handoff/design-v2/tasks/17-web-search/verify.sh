#!/usr/bin/env bash
set -e
. ${DESIGN_V2:-docs/handoff/design-v2}/lib/common.sh
cat > "$P/probe.ts" <<'TS'
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { hookAssetImports, renderDom } from './dom-probe.ts';
hookAssetImports();
const { museView } = await import('../../src/web/muse/routes.ts');
assert.equal(museView('/search'), 'search');
assert.equal(museView('/menu'), 'menu');
assert.equal(museView('/apps'), null);

const { MuseSearchPage } = await import('../../src/web/muse/search/search-page.tsx');
const searchCalls: string[] = [];
const searchLoad = async <T,>(path: string): Promise<T> => {
  searchCalls.push(path);
  const q = new URLSearchParams(path.split('?')[1]).get('q');
  if (q === 'boom') throw new Error('Synthetic search failure');
  if (q === 'nothing')
    return { query: q, files: [], goals: [], ideas: [], memory: [], sources: { files: 'ok', memory: 'unavailable' } } as T;
  return {
    query: q,
    files: [{ space: 'shared', path: 'deep/Report.md', name: 'Report.md', ext: 'md', size: 5, kind: 'file', updatedAt: '2026-12-03T10:00:00.000Z' }],
    goals: [{ id: 'g1', title: 'Goal hit', detail: '', done: false, createdAt: '', updatedAt: '' }],
    ideas: [{ id: 'i1', title: 'Idea hit', detail: 'why', createdAt: '', updatedAt: '' }],
    memory: [{ kind: 'observation', title: 'Memory hit', text: 'Memory <img src=x> text', at: '2026-12-04T10:00:00.000Z' }],
    sources: { files: 'ok', memory: 'ok' },
  } as T;
};
let dom = await renderDom(createElement(MuseSearchPage, { load: searchLoad }));
await dom.settle();
assert.ok(dom.one('muse-search'));
assert.equal(searchCalls.length, 0, '未送出前不可查詢');
assert.equal(dom.one('muse-search-none'), null);
await dom.type(dom.one('muse-search-input'), '   ');
await dom.submit(dom.one('muse-search-form'));
assert.equal(searchCalls.length, 0);
await dom.type(dom.one('muse-search-input'), '  報告 a&b  ');
await dom.submit(dom.one('muse-search-form'));
assert.deepEqual(searchCalls, [`/api/muse/search?q=${encodeURIComponent('報告 a&b')}`]);
assert.equal(dom.all('muse-search-file').length, 1);
assert.ok(dom.one('muse-search-file')!.textContent!.includes('Report.md'));
assert.ok(dom.one('muse-search-file')!.textContent!.includes('shared/deep/Report.md'));
assert.ok(dom.one('muse-search-goal')!.textContent!.includes('Goal hit'));
assert.ok(dom.one('muse-search-idea')!.textContent!.includes('Idea hit'));
assert.ok(dom.one('muse-search-memory')!.textContent!.includes('Memory <img src=x> text'));
assert.equal(dom.one('muse-search-memory')!.querySelector('img'), null);
assert.equal(dom.one('muse-search-none'), null);
assert.equal(dom.one('muse-search-memory-unavailable'), null);
await dom.type(dom.one('muse-search-input'), 'nothing');
await dom.submit(dom.one('muse-search-form'));
assert.ok(dom.one('muse-search-none'));
assert.ok(dom.one('muse-search-memory-unavailable'));
assert.equal(dom.all('muse-search-file').length, 0);
await dom.type(dom.one('muse-search-input'), 'boom');
await dom.submit(dom.one('muse-search-form'));
assert.ok(dom.one('muse-search-error')!.textContent!.includes('Synthetic search failure'));
await dom.done();
const { MuseCenter } = await import('../../src/web/muse/wiring.tsx');
const cases = [
  ['/search', 'muse-search'],
] as const;
dom = await renderDom(
  createElement(
    'div',
    null,
    cases.map(([path]) =>
      createElement('section', { key: path, 'data-route': path }, createElement(MuseCenter, { path, chat: null, workspaceMain: null })),
    ),
  ),
);
await dom.settle(200);
for (const [path, testid] of cases)
  assert.ok(dom.document.querySelector(`[data-route="${path}"] [data-testid="${testid}"]`), `${path} → ${testid}`);
assert.equal(dom.document.querySelector('.muse-empty-state'), null, '/search 不再是空白佔位');
await dom.done();
console.log('probe web search ok');
TS
probe probe.ts
muse_regression
no_comments src/web/muse/search/search-page.tsx
if grep -n "dangerouslySetInnerHTML" src/web/muse/search/search-page.tsx; then
  echo "verify: 不可用 dangerouslySetInnerHTML" >&2
  exit 1
fi
if ! git diff --quiet HEAD -- src/web/muse/data.ts src/web/muse/nav.ts; then
  echo "verify: 不可改 src/web/muse/data.ts src/web/muse/nav.ts" >&2
  exit 1
fi
no_width_media
no_new_deps
static_checks
