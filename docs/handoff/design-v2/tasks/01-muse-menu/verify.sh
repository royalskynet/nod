#!/usr/bin/env bash
set -e
. ${DESIGN_V2:-docs/handoff/design-v2}/lib/common.sh
cat > "$P/probe.ts" <<'TS'
import assert from 'node:assert/strict';
import { act, createElement } from 'react';
import { hookAssetImports, renderDom } from './dom-probe.ts';
hookAssetImports();
const { museView } = await import('../../src/web/muse/routes.ts');
assert.equal(museView('/menu'), 'menu');
const { MuseShell } = await import('../../src/web/muse/shell.tsx');
const { MuseCenter } = await import('../../src/web/muse/wiring.tsx');
const { MuseMoreSheet } = await import('../../src/web/muse/menu/more-sheet.tsx');
const shell = (path: string) =>
  createElement(MuseShell, {
    path,
    center: createElement(MuseCenter, { path, chat: null, workspaceMain: null }),
  });

let dom = await renderDom(shell('/'));
assert.equal(dom.one('muse-more-sheet'), null, '預設不顯示面板');
const more = dom.document.querySelector('[data-testid="muse-tabbar"] [data-testid="muse-nav-item-menu"]')!;
assert.ok(more);
assert.ok(more.textContent!.includes('More'));
assert.equal(more.getAttribute('aria-expanded'), 'false');
await dom.click(more);
assert.equal(dom.window.location.pathname, '/', '「更多」不可導頁');
const sheet = dom.one('muse-more-sheet')!;
assert.ok(sheet, '點「更多」要打開面板');
assert.equal(sheet.getAttribute('role'), 'dialog');
assert.equal(more.getAttribute('aria-expanded'), 'true');
assert.deepEqual(
  [...sheet.querySelectorAll('[data-testid^="muse-more-"]')].map((node) => node.getAttribute('data-testid')),
  [
    'muse-more-tab-chat',
    'muse-more-tab-feed',
    'muse-more-tab-ideas',
    'muse-more-tab-goals',
    'muse-more-tab-library',
    'muse-more-create-space',
    'muse-more-report',
    'muse-more-settings',
  ],
);
for (const text of ['More', 'Tabs', 'Spaces', 'Create space', 'Report a problem', 'Settings'])
  assert.ok(sheet.textContent!.includes(text), text);
assert.equal((dom.one('muse-more-report') as HTMLButtonElement).disabled, true);
await dom.click(dom.one('muse-more-tab-goals'));
assert.equal(dom.window.location.pathname, '/goals');
assert.equal(dom.one('muse-more-sheet'), null, '選了項目要關閉面板');

await dom.click(more);
assert.ok(dom.one('muse-more-sheet'));
await dom.click(dom.one('muse-more-backdrop'));
assert.equal(dom.one('muse-more-sheet'), null, '點背景要關閉');
await dom.click(more);
await act(async () => {
  dom.one('muse-more-sheet')!.dispatchEvent(
    new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
  );
});
await dom.settle();
assert.equal(dom.one('muse-more-sheet'), null, 'Escape 要關閉');
await dom.click(more);
await dom.click(more);
assert.equal(dom.one('muse-more-sheet'), null, '再點一次「更多」要關閉');
await dom.click(more);
await dom.click(dom.one('muse-more-create-space'));
assert.equal(dom.window.location.pathname, '/spaces/new');
await dom.click(more);
await dom.click(dom.one('muse-more-settings'));
assert.equal(dom.window.location.pathname, '/settings');
await dom.done();

dom = await renderDom(shell('/menu'), 'https://nod.example.test/menu');
assert.ok(dom.one('muse-more-sheet'), '/menu 直接進來要顯示面板');
assert.equal(dom.document.querySelector('.muse-empty-state'), null, '/menu 不再是空白佔位頁');
await dom.click(dom.one('muse-more-backdrop'));
assert.equal(dom.window.location.pathname, '/');
await dom.done();

let closed = 0;
let reported = 0;
dom = await renderDom(
  createElement(MuseMoreSheet, {
    open: true,
    spaces: [
      { id: 'shared', name: 'Shared space' },
      { id: 'Research 2026', name: 'Research 2026' },
    ],
    onClose: () => {
      closed += 1;
    },
    onReport: () => {
      reported += 1;
    },
  }),
);
assert.deepEqual(dom.all('muse-more-space').map((node) => node.getAttribute('data-space')), ['shared', 'Research 2026']);
assert.ok(dom.all('muse-more-space')[0].textContent!.includes('Shared space'));
const order = [...dom.one('muse-more-sheet')!.querySelectorAll('[data-testid^="muse-more-"]')].map((node) =>
  node.getAttribute('data-testid'),
);
assert.ok(order.indexOf('muse-more-tab-library') < order.indexOf('muse-more-space'));
assert.ok(order.lastIndexOf('muse-more-space') < order.indexOf('muse-more-create-space'));
assert.equal((dom.one('muse-more-report') as HTMLButtonElement).disabled, false);
await dom.click(dom.one('muse-more-report'));
assert.equal(reported, 1);
assert.equal(closed, 1);
await dom.click(dom.all('muse-more-space')[1]);
assert.equal(dom.window.location.pathname, '/library');
assert.equal(closed, 2);
await dom.done();
dom = await renderDom(createElement(MuseMoreSheet, { open: false, onClose: () => {} }));
assert.equal(dom.one('muse-more-sheet'), null);
assert.equal(dom.one('muse-more-backdrop'), null);
await dom.done();
console.log('probe 01 ok');
TS
probe probe.ts
muse_regression
no_comments src/web/muse/menu/more-sheet.tsx
no_new_deps
static_checks
