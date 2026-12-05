#!/usr/bin/env bash
set -e
. ${DESIGN_V2:-docs/handoff/design-v2}/lib/common.sh
cp "$LIB/layout-measure.ts" "$P/layout-measure.ts"
cat > "$P/probe.ts" <<'TS'
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { hookAssetImports, renderDom } from './dom-probe.ts';
import { measure, museCss, type Box } from './layout-measure.ts';
hookAssetImports();
const layout = await import('../../src/web/muse/layout.ts');
assert.equal(layout.museLayout(), 'phone', '沒有 window 時回預設值');
assert.equal(layout.museVariant(), 'app', '預設變體是 app');
assert.doesNotThrow(() => layout.setMuseLayout('desktop'));
assert.doesNotThrow(() => layout.setMuseVariant('web'));

const { MuseShell } = await import('../../src/web/muse/shell.tsx');
const shell = () =>
  createElement(MuseShell, {
    path: '/',
    center: createElement('div', { 'data-testid': 'probe-tall', style: { height: 3000, flex: 'none' } }, 'tall'),
    panel: createElement('div', null, 'panel'),
  });

let dom = await renderDom(shell());
const frame = () => dom.one('muse-frame')!;
assert.ok(frame(), '要有 muse-frame');
assert.equal(frame().getAttribute('data-layout'), 'phone', '預設 phone');
assert.equal(frame().getAttribute('data-variant'), 'app', '預設 app');
assert.equal(dom.one('muse-shell')!.parentElement, frame(), 'muse-shell 要直接包在 muse-frame 裡');
assert.ok(frame().contains(dom.one('muse-tabbar')), '分頁列在 frame 內');
const phoneHtml = dom.document.getElementById('root')!.innerHTML;

await dom.click(dom.one('muse-nav-item-menu'));
assert.ok(frame().contains(dom.one('muse-more-sheet')), '「更多」面板要在 frame 內');
assert.ok(dom.one('muse-more-layout'), '面板內要有切換桌面版面的按鈕');
await dom.click(dom.one('muse-more-layout'));
assert.equal(frame().getAttribute('data-layout'), 'desktop');
assert.equal(dom.window.localStorage.getItem('nod.muse.layout'), 'desktop');
assert.equal(dom.one('muse-more-sheet'), null, '切換後面板關閉');
assert.equal(layout.museLayout(), 'desktop');
await dom.click(dom.one('muse-layout-toggle'));
assert.equal(frame().getAttribute('data-layout'), 'phone');
assert.equal(dom.window.localStorage.getItem('nod.muse.layout'), 'phone');

dom.window.localStorage.setItem('nod.muse.layout', 'tablet');
assert.equal(layout.museLayout(), 'phone', '不合法的值回預設');
dom.window.localStorage.setItem('nod.muse.variant', 'web');
assert.equal(layout.museVariant(), 'web');
dom.window.localStorage.setItem('nod.muse.variant', 'tv');
assert.equal(layout.museVariant(), 'app');
layout.setMuseVariant('web');
assert.equal(dom.window.localStorage.getItem('nod.muse.variant'), 'web');
layout.setMuseVariant('app');
assert.equal(layout.museVariant(), 'app');
const storage = Object.getOwnPropertyDescriptor(dom.window, 'localStorage');
Object.defineProperty(dom.window, 'localStorage', {
  configurable: true,
  get() {
    throw new Error('synthetic storage failure');
  },
});
assert.equal(layout.museLayout(), 'phone', 'localStorage 丟錯時回預設');
assert.equal(layout.museVariant(), 'app');
assert.doesNotThrow(() => layout.setMuseLayout('desktop'));
assert.doesNotThrow(() => layout.setMuseVariant('web'));
if (storage) Object.defineProperty(dom.window, 'localStorage', storage);
await dom.done();

dom = await renderDom(shell(), 'https://nod.example.test/?layout=desktop&variant=web');
assert.equal(dom.one('muse-frame')!.getAttribute('data-layout'), 'desktop');
assert.equal(dom.one('muse-frame')!.getAttribute('data-variant'), 'web');
assert.equal(dom.window.localStorage.getItem('nod.muse.layout'), 'desktop', '查詢參數要寫進 localStorage');
assert.equal(dom.window.localStorage.getItem('nod.muse.variant'), 'web');
const desktopHtml = dom.document.getElementById('root')!.innerHTML;
await dom.done();

const { MuseMoreSheet } = await import('../../src/web/muse/menu/more-sheet.tsx');
dom = await renderDom(createElement(MuseMoreSheet, { open: true, onClose: () => {} }));
assert.equal(dom.one('muse-more-layout'), null, '沒給 onLayout 就不渲染');
assert.ok(dom.one('muse-more-settings'));
await dom.done();

const measured = measure(
  process.argv[2],
  [
    { name: 'phone1440', html: phoneHtml, width: 1440 },
    { name: 'phone390', html: phoneHtml, width: 390 },
    { name: 'desktop1440', html: desktopHtml, width: 1440 },
    { name: 'desktop390', html: desktopHtml, width: 390 },
  ],
  museCss(),
  ['muse-frame', 'muse-shell', 'muse-nav', 'muse-panel', 'muse-tabbar', 'muse-center'],
);
console.log(JSON.stringify(measured));
const box = (name: string, id: string) => {
  const value = measured[name][id] as Box | null;
  assert.ok(value, `${name} 缺少 ${id}`);
  return value;
};
const shown = (name: string, id: string) => box(name, id).display !== 'none' && box(name, id).width > 0;
const near = (a: number, b: number, label: string) => assert.ok(Math.abs(a - b) <= 1, `${label}：${a} 應約等於 ${b}`);
const tabbarAtBottom = (name: string) => {
  assert.ok(shown(name, 'muse-tabbar'), `${name} 要顯示底部分頁列`);
  near(box(name, 'muse-tabbar').bottom, 800, `${name} 分頁列底部`);
  assert.ok(box(name, 'muse-tabbar').left >= box(name, 'muse-shell').left - 1, `${name} 分頁列左緣不可超出`);
  assert.ok(box(name, 'muse-tabbar').right <= box(name, 'muse-shell').right + 1, `${name} 分頁列右緣不可超出`);
  assert.ok(box(name, 'muse-center').bottom <= box(name, 'muse-tabbar').top + 12, `${name} 內容不可被分頁列蓋住太多`);
};

assert.equal(measured.phone1440.viewport!.width, 1440);
assert.ok(box('phone1440', 'muse-shell').width <= 430, `1440 寬度下版面寬 ${box('phone1440', 'muse-shell').width} 應 ≤ 430`);
assert.ok(box('phone1440', 'muse-shell').width >= 390, '1440 寬度下版面不可小於 390');
near(box('phone1440', 'muse-shell').left, 1440 - box('phone1440', 'muse-shell').right, 'phone1440 置中');
tabbarAtBottom('phone1440');
assert.equal(shown('phone1440', 'muse-nav'), false, 'phone1440 不顯示左導航');
assert.equal(shown('phone1440', 'muse-panel'), false, 'phone1440 不顯示右面板');

near(box('phone390', 'muse-shell').width, 390, 'phone390 版面寬');
tabbarAtBottom('phone390');
assert.equal(shown('phone390', 'muse-nav'), false);

near(box('desktop1440', 'muse-shell').width, 1440, 'desktop1440 版面寬');
assert.ok(shown('desktop1440', 'muse-nav'), 'desktop1440 顯示左導航');
assert.ok(shown('desktop1440', 'muse-panel'), 'desktop1440 顯示右面板');
assert.equal(shown('desktop1440', 'muse-tabbar'), false, 'desktop1440 不顯示分頁列');
near(box('desktop1440', 'muse-shell').bottom, 800, 'desktop1440 版面高度');

near(box('desktop390', 'muse-shell').width, 390, 'desktop390 版面寬');
tabbarAtBottom('desktop390');
assert.equal(shown('desktop390', 'muse-nav'), false);
console.log('probe phone layout ok');
TS
pnpm exec tsx "$P/probe.ts" "$P"
muse_regression
no_width_media
no_comments src/web/muse/layout.ts
for f in src/web/app.tsx src/web/styles.css src/web/components src/web/muse/nav.ts src/web/muse/routes.ts src/web/muse/wiring.tsx; do
  if ! git diff --quiet HEAD -- "$f"; then
    echo "verify: 不可改 $f" >&2
    exit 1
  fi
done
if grep -nE "matchMedia|addEventListener\('resize'" src/web/muse/layout.ts src/web/muse/shell.tsx; then
  echo "verify: 不可用 JavaScript 量視窗寬度決定版面" >&2
  exit 1
fi
no_new_deps
static_checks
