#!/usr/bin/env bash
set -e
. /Users/51mini/dev/ether-projects/plans/nod-nodocker-20261203/design-v2/lib/common.sh
cp "$LIB/layout-measure.ts" "$P/layout-measure.ts"
cat > "$P/probe.ts" <<'TS'
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { hookAssetImports, renderDom } from './dom-probe.ts';
import { measure, museCss, type Box } from './layout-measure.ts';
hookAssetImports();
const nav = await import('../../src/web/muse/nav.ts');
assert.deepEqual(
  nav.museAppTabItems.map((item: { key: string }) => item.key),
  ['chat', 'feed', 'ideas', 'goals', 'library'],
);
assert.deepEqual(
  nav.museAppTabItems.map((item: { path: string; testid: string }) => [item.path, item.testid]),
  nav.museTabItems.filter((item: { key: string }) => item.key !== 'menu').map((item: { path: string; testid: string }) => [item.path, item.testid]),
);
assert.equal(nav.museTabItems.length, 6, '既有的 museTabItems 不可改');

const { museTopAction } = await import('../../src/web/muse/app-chrome/top-bar.tsx');
assert.equal(museTopAction('/library'), 'more');
assert.equal(museTopAction('/goals'), 'more');
assert.equal(museTopAction('/goals/x'), 'more');
assert.equal(museTopAction('/feed'), 'filter');
assert.equal(museTopAction('/ideas'), null);
assert.equal(museTopAction('/'), null);
assert.equal(museTopAction('/libraryx'), null);

const { MuseShell } = await import('../../src/web/muse/shell.tsx');
const actions: string[] = [];
const shell = (path: string, extra: Record<string, unknown> = {}) =>
  createElement(MuseShell, {
    path,
    center: createElement('div', { 'data-testid': 'probe-tall', style: { height: 3000, flex: 'none' } }, 'tall'),
    panel: createElement('div', null, 'panel'),
    drawer: createElement('div', { 'data-testid': 'probe-rooms' }, 'rooms'),
    ...extra,
  });
const tabs = (dom: Awaited<ReturnType<typeof renderDom>>) => [
  ...dom.one('muse-tabbar')!.querySelectorAll('button'),
].map((button) => button.getAttribute('data-testid'));

let dom = await renderDom(shell('/library'), 'https://nod.example.test/library');
const frame = () => dom.one('muse-frame')!;
assert.equal(frame().getAttribute('data-variant'), 'app');
assert.deepEqual(tabs(dom), ['muse-nav-item-chat', 'muse-nav-item-feed', 'muse-nav-item-ideas', 'muse-nav-item-goals', 'muse-nav-item-library']);
assert.equal(dom.one('muse-tabbar')!.querySelector('[aria-current="page"]')!.getAttribute('data-testid'), 'muse-nav-item-library');
for (const button of dom.one('muse-tabbar')!.querySelectorAll('button'))
  assert.ok((button.textContent ?? '').trim() || button.getAttribute('aria-label'), '分頁按鈕要有可及名稱');
assert.ok(dom.one('muse-shell')!.contains(dom.one('muse-topbar')), '頂部列在 muse-shell 內');
assert.equal(dom.one('muse-topbar-name')!.textContent, 'Nod');
assert.equal(dom.one('muse-topbar-avatar')!.tagName, 'SPAN');
assert.equal(dom.one('muse-topbar-avatar')!.textContent, 'N');
assert.equal(dom.one('muse-topbar-action')!.getAttribute('data-kind'), 'more');
assert.equal((dom.one('muse-topbar-action') as HTMLButtonElement).disabled, true, '沒有處理函式時 disabled');
assert.equal(dom.one('muse-topbar-menu')!.getAttribute('aria-expanded'), 'false');
assert.equal(dom.one('muse-navdrawer'), null);
const appHtml = dom.document.getElementById('root')!.innerHTML;

await dom.click(dom.one('muse-topbar-menu'));
assert.equal(dom.one('muse-topbar-menu')!.getAttribute('aria-expanded'), 'true');
const drawer = () => dom.one('muse-navdrawer')!;
assert.ok(frame().contains(drawer()), '抽屜在 frame 內');
assert.equal(drawer().getAttribute('role'), 'dialog');
assert.deepEqual(
  [...drawer().querySelectorAll('[data-testid^="muse-navdrawer-item-"]')].map((item) => item.getAttribute('data-testid')),
  ['search', 'spaces', 'create-space', 'install-app', 'settings'].map((key) => `muse-navdrawer-item-${key}`),
);
assert.ok(dom.one('muse-navdrawer-rooms')!.contains(dom.one('probe-rooms')), '抽屜內要放既有的 drawer 內容');
assert.equal(dom.one('muse-navdrawer-layout')!.textContent, 'Desktop layout');
await dom.click(dom.one('muse-navdrawer-item-search'));
assert.equal(dom.window.location.pathname, '/search');
assert.equal(dom.one('muse-navdrawer'), null, '導頁後關閉抽屜');

await dom.click(dom.one('muse-topbar-menu'));
await dom.click(dom.one('muse-navdrawer-backdrop'));
assert.equal(dom.one('muse-navdrawer'), null, '點背景關閉');
await dom.click(dom.one('muse-topbar-menu'));
await dom.click(dom.one('muse-navdrawer-item-install-app'));
assert.equal(dom.window.location.pathname, '/apps');

await dom.click(dom.one('muse-topbar-menu'));
await dom.click(dom.one('muse-navdrawer-layout'));
assert.equal(frame().getAttribute('data-layout'), 'desktop');
assert.equal(dom.window.localStorage.getItem('nod.muse.layout'), 'desktop');
assert.equal(dom.one('muse-navdrawer'), null);
await dom.click(dom.one('muse-topbar-menu'));
assert.equal(dom.one('muse-navdrawer-layout')!.textContent, 'Phone layout');
await dom.click(dom.one('muse-navdrawer-layout'));
assert.equal(frame().getAttribute('data-layout'), 'phone');

await dom.click(dom.one('muse-topbar-menu'));
await dom.click(dom.one('muse-navdrawer-variant'));
assert.equal(frame().getAttribute('data-variant'), 'web');
assert.equal(dom.window.localStorage.getItem('nod.muse.variant'), 'web');
assert.equal(dom.one('muse-navdrawer'), null);
assert.equal(dom.one('muse-topbar'), null, 'web 變體沒有頂部列');
assert.equal(tabs(dom).length, 6);
assert.ok(tabs(dom).includes('muse-nav-item-menu'));
const webHtml = dom.document.getElementById('root')!.innerHTML;
await dom.click(dom.one('muse-nav-item-menu'));
assert.ok(dom.one('muse-more-sheet'));
await dom.click(dom.one('muse-more-variant'));
assert.equal(frame().getAttribute('data-variant'), 'app');
assert.equal(dom.window.localStorage.getItem('nod.muse.variant'), 'app');
assert.equal(dom.one('muse-more-sheet'), null);
assert.equal(tabs(dom).length, 5);
await dom.done();

dom = await renderDom(
  shell('/feed', { name: 'Synthetic', avatar: 'https://nod.example.test/a.png', onTopAction: (kind: string) => actions.push(kind) }),
  'https://nod.example.test/feed',
);
assert.equal(dom.one('muse-topbar-name')!.textContent, 'Synthetic');
assert.equal(dom.one('muse-topbar-avatar')!.tagName, 'IMG');
assert.equal(dom.one('muse-topbar-action')!.getAttribute('data-kind'), 'filter');
assert.equal((dom.one('muse-topbar-action') as HTMLButtonElement).disabled, false);
await dom.click(dom.one('muse-topbar-action'));
assert.deepEqual(actions, ['filter']);
await dom.done();

dom = await renderDom(shell('/ideas'), 'https://nod.example.test/ideas');
assert.ok(dom.one('muse-topbar'));
assert.equal(dom.one('muse-topbar-action'), null, 'Ideas 沒有右上動作鈕');
await dom.done();

dom = await renderDom(shell('/library'), 'https://nod.example.test/library?layout=desktop');
const appDesktopHtml = dom.document.getElementById('root')!.innerHTML;
await dom.done();

const { MuseMoreSheet } = await import('../../src/web/muse/menu/more-sheet.tsx');
dom = await renderDom(createElement(MuseMoreSheet, { open: true, onClose: () => {} }));
assert.equal(dom.one('muse-more-variant'), null, '沒給 onVariant 就不渲染');
await dom.done();

const measured = measure(
  process.argv[2],
  [
    { name: 'app390', html: appHtml, width: 390 },
    { name: 'app1440', html: appHtml, width: 1440 },
    { name: 'web390', html: webHtml, width: 390 },
    { name: 'appDesktop1440', html: appDesktopHtml, width: 1440 },
  ],
  museCss(),
  ['muse-shell', 'muse-nav', 'muse-tabbar', 'muse-topbar', 'muse-topbar-menu', 'muse-topbar-identity', 'muse-topbar-action'],
);
console.log(JSON.stringify(measured));
const box = (name: string, id: string) => {
  const value = measured[name][id] as Box | null;
  assert.ok(value, `${name} 缺少 ${id}`);
  return value;
};
const shown = (name: string, id: string) => {
  const value = measured[name][id] as Box | null;
  return Boolean(value && value.display !== 'none' && value.width > 0);
};
for (const name of ['app390', 'app1440']) {
  const outer = box(name, 'muse-shell');
  assert.ok(shown(name, 'muse-topbar'), `${name} 顯示頂部列`);
  const top = box(name, 'muse-topbar');
  assert.ok(top.top >= -1 && top.top <= 60, `${name} 頂部列貼頂`);
  assert.ok(top.left >= outer.left - 1 && top.right <= outer.right + 1, `${name} 頂部列不超出版面`);
  const menu = box(name, 'muse-topbar-menu');
  const identity = box(name, 'muse-topbar-identity');
  const action = box(name, 'muse-topbar-action');
  assert.ok(menu.right <= identity.left + 1, `${name} 漢堡在身分區左邊`);
  assert.ok(identity.right <= action.left + 1, `${name} 動作鈕在身分區右邊`);
  assert.ok(menu.width >= 36 && menu.width <= 56, `${name} 漢堡鈕約 44px`);
  assert.ok(
    Math.abs((identity.left + identity.right) / 2 - (outer.left + outer.right) / 2) <= 24,
    `${name} 身分區置中`,
  );
  assert.ok(shown(name, 'muse-tabbar'), `${name} 顯示分頁列`);
  const bar = box(name, 'muse-tabbar');
  assert.ok(bar.left >= outer.left + 8, `${name} 分頁列左側內縮（${bar.left} vs ${outer.left}）`);
  assert.ok(bar.right <= outer.right - 8, `${name} 分頁列右側內縮`);
  assert.ok(800 - bar.bottom >= 4 && 800 - bar.bottom <= 60, `${name} 分頁列浮在底部上方（底部 ${bar.bottom}）`);
  assert.ok(bar.bottom - bar.top <= 90, `${name} 分頁列高度`);
  assert.equal(shown(name, 'muse-nav'), false, `${name} 不顯示左導航`);
}
assert.ok(box('app1440', 'muse-shell').width <= 430);
assert.equal(shown('web390', 'muse-topbar'), false, 'web 變體不顯示頂部列');
assert.ok(Math.abs(box('web390', 'muse-tabbar').bottom - 800) <= 1, 'web 變體分頁列貼底');
assert.ok(box('web390', 'muse-tabbar').left <= 1 && box('web390', 'muse-tabbar').right >= 389, 'web 變體分頁列貼齊左右');
assert.equal(shown('appDesktop1440', 'muse-topbar'), false, '桌面版面不顯示頂部列');
assert.ok(shown('appDesktop1440', 'muse-nav'), '桌面版面顯示左導航');
assert.equal(shown('appDesktop1440', 'muse-tabbar'), false, '桌面版面不顯示分頁列');
console.log('probe app chrome ok');
TS
pnpm exec tsx "$P/probe.ts" "$P"
muse_regression
if ! git diff --quiet HEAD -- tests/muse-wiring.test.ts tests/muse-assistant-panel.test.ts; then
  echo "verify: 只准改 tests/muse-shell.test.ts" >&2
  exit 1
fi
removed="$(git diff HEAD --numstat -- tests/muse-shell.test.ts | awk '{print $2}')"
if [ "${removed:-0}" -gt 3 ]; then
  echo "verify: tests/muse-shell.test.ts 刪除超過 3 行，既有測試不可大改" >&2
  exit 1
fi
no_width_media
no_comments src/web/muse/app-chrome/top-bar.tsx src/web/muse/app-chrome/nav-drawer.tsx
for f in src/web/app.tsx src/web/styles.css src/web/components src/web/muse/routes.ts src/web/muse/wiring.tsx src/web/muse/layout.ts src/web/muse/layout.css src/web/muse/tokens.css; do
  if ! git diff --quiet HEAD -- "$f"; then
    echo "verify: 不可改 $f" >&2
    exit 1
  fi
done
no_new_deps
static_checks
