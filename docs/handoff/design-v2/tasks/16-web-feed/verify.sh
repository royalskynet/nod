#!/usr/bin/env bash
set -e
. ${DESIGN_V2:-docs/handoff/design-v2}/lib/common.sh
cat > "$P/probe.ts" <<'TS'
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { hookAssetImports, renderDom } from './dom-probe.ts';
hookAssetImports();
const { museView } = await import('../../src/web/muse/routes.ts');
assert.equal(museView('/feed'), 'feed');
assert.equal(museView('/apps'), null);

const { MuseFeedPage } = await import('../../src/web/muse/feed/feed-page.tsx');
let feedMode: 'ok' | 'error' = 'ok';
const feedLoad = async <T,>(path: string): Promise<T> => {
  assert.equal(path, '/api/muse/feed');
  if (feedMode === 'error') throw new Error('Synthetic feed failure');
  return {
    cards: [
      { id: 'task:t2', title: 'New task', summary: 'Drafting <i>now</i>', time: '2026-12-05T10:00:00.000Z', source: 'task' },
      { id: 'file:shared/a.md', title: 'a.md', summary: 'shared/a.md', time: '2026-12-03T10:00:00.000Z', source: 'file' },
    ],
    sources: { tasks: 'ok', files: 'ok', memory: 'unavailable' },
  } as T;
};
let dom = await renderDom(createElement(MuseFeedPage, { load: feedLoad }));
await dom.settle();
assert.ok(dom.one('muse-feed-stream'));
assert.equal(dom.all('muse-feed-card').length, 2);
assert.ok(dom.all('muse-feed-card')[0].textContent!.includes('New task'));
assert.ok(dom.all('muse-feed-card')[0].textContent!.includes('Drafting <i>now</i>'));
assert.equal(dom.all('muse-feed-card')[0].querySelector('i'), null);
assert.ok(
  dom.all('muse-feed-card')[0].textContent!.includes(new Date('2026-12-05T10:00:00.000Z').toLocaleString()),
);
assert.deepEqual(
  dom.all('muse-feed-source-unavailable').map((node) => node.getAttribute('data-source')),
  ['memory'],
);
assert.equal(dom.one('muse-feed-loading'), null);
assert.equal(dom.one('muse-feed-error'), null);
await dom.done();
feedMode = 'error';
dom = await renderDom(createElement(MuseFeedPage, { load: feedLoad }));
await dom.settle();
assert.ok(dom.one('muse-feed-stream'));
assert.ok(dom.one('muse-feed-error')!.textContent!.includes('Synthetic feed failure'));
assert.equal(dom.all('muse-feed-card').length, 0);
await dom.done();
const { MuseCenter } = await import('../../src/web/muse/wiring.tsx');
const cases = [
  ['/feed', 'muse-feed-stream'],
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
assert.equal(dom.one('muse-page-title')?.textContent, 'Feed', '頁面大標題');
for (const [path, testid] of cases)
  assert.ok(dom.document.querySelector(`[data-route="${path}"] [data-testid="${testid}"]`), `${path} → ${testid}`);
assert.ok(dom.one('muse-feed-error') || dom.one('muse-feed-loading'), '/feed 預設要渲染 MuseFeedPage');
await dom.done();
dom = await renderDom(
  createElement(MuseCenter, {
    path: '/feed',
    chat: null,
    workspaceMain: null,
    feedCards: [{ id: 'legacy', title: 'Legacy card', summary: 'kept', time: 'now' }],
  }),
);
assert.equal(dom.all('muse-feed-card').length, 1);
assert.ok(dom.document.body.textContent!.includes('Legacy card'));
await dom.done();
console.log('probe web feed ok');
TS
probe probe.ts
muse_regression
no_comments src/web/muse/feed/feed-page.tsx
if grep -n "dangerouslySetInnerHTML" src/web/muse/feed/feed-page.tsx; then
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
