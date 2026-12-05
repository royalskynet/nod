#!/usr/bin/env bash
set -e
. ${DESIGN_V2:-docs/handoff/design-v2}/lib/common.sh
cat > "$P/probe.ts" <<'TS'
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { hookAssetImports, renderDom } from './dom-probe.ts';
hookAssetImports();
const { museView } = await import('../../src/web/muse/routes.ts');
assert.equal(museView('/spaces'), 'spaces');
assert.equal(museView('/spaces/new'), 'space-new');
assert.equal(museView('/apps'), null);

const { MuseSpacesPage } = await import('../../src/web/muse/spaces/spaces-page.tsx');
const spaceCalls: Array<{ path: string; method: string; body?: unknown }> = [];
let spacesAvailable = true;
const spacesLoad = async <T,>(path: string, options: RequestInit = {}): Promise<T> => {
  const method = options.method ?? 'GET';
  const body = typeof options.body === 'string' ? JSON.parse(options.body) : undefined;
  spaceCalls.push({ path, method, body });
  if (method === 'POST') {
    if (body.name === 'shared') throw new Error('A space with this name already exists.');
    return { space: { id: body.name, name: body.name, files: 0, updatedAt: null } } as T;
  }
  return {
    available: spacesAvailable,
    spaces: spacesAvailable
      ? [
          { id: '_root', name: 'Home', files: 1, updatedAt: null },
          { id: 'shared', name: 'shared', files: 3, updatedAt: '2026-12-03T10:00:00.000Z' },
        ]
      : [],
  } as T;
};
let dom = await renderDom(createElement(MuseSpacesPage, { create: false, load: spacesLoad }), 'https://nod.example.test/spaces');
await dom.settle();
assert.ok(dom.one('muse-spaces'));
assert.deepEqual(dom.all('muse-space-row').map((node) => node.getAttribute('data-space')), ['_root', 'shared']);
assert.ok(dom.all('muse-space-row')[1].textContent!.includes('shared'));
await dom.click(dom.one('muse-space-new'));
assert.equal(dom.window.location.pathname, '/spaces/new');
await dom.click(dom.all('muse-space-row')[1]);
assert.equal(dom.window.location.pathname, '/library');
await dom.done();
spacesAvailable = false;
dom = await renderDom(createElement(MuseSpacesPage, { create: false, load: spacesLoad }));
await dom.settle();
assert.ok(dom.one('muse-spaces-unavailable'));
await dom.done();
spacesAvailable = true;

dom = await renderDom(createElement(MuseSpacesPage, { create: true, load: spacesLoad }), 'https://nod.example.test/spaces/new');
await dom.settle();
assert.ok(dom.one('muse-space-create'));
spaceCalls.length = 0;
await dom.type(dom.one('muse-space-input'), '  ');
await dom.submit(dom.one('muse-space-form'));
assert.equal(spaceCalls.filter((call) => call.method === 'POST').length, 0);
await dom.type(dom.one('muse-space-input'), 'shared');
await dom.submit(dom.one('muse-space-form'));
assert.ok(dom.one('muse-space-error')!.textContent!.includes('already exists'));
assert.equal(dom.window.location.pathname, '/spaces/new');
await dom.type(dom.one('muse-space-input'), '  Research 2026 ');
await dom.submit(dom.one('muse-space-form'));
assert.deepEqual(spaceCalls.at(-1), { path: '/api/muse/spaces', method: 'POST', body: { name: 'Research 2026' } });
assert.equal(dom.window.location.pathname, '/spaces');
await dom.done();

const { MuseShell } = await import('../../src/web/muse/shell.tsx');
const shellCalls: string[] = [];
let shellFails = false;
const shellLoad = async <T,>(path: string): Promise<T> => {
  shellCalls.push(path);
  if (shellFails) throw new Error('Synthetic spaces failure');
  return {
    available: true,
    spaces: [
      { id: '_root', name: 'Home', files: 1, updatedAt: null },
      { id: 'muse', name: 'muse', files: 2, updatedAt: null },
      { id: 'shared', name: 'shared', files: 3, updatedAt: null },
    ],
  } as T;
};
dom = await renderDom(createElement(MuseShell, { path: '/', center: null, load: shellLoad }), 'https://nod.example.test/?variant=web');
await dom.settle();
assert.equal(shellCalls.length, 0, '面板沒開不可載入空間');
await dom.click(dom.document.querySelector('[data-testid="muse-tabbar"] [data-testid="muse-nav-item-menu"]'));
await dom.settle();
assert.deepEqual(shellCalls, ['/api/muse/spaces']);
assert.deepEqual(dom.all('muse-more-space').map((node) => node.getAttribute('data-space')), ['shared']);
await dom.done();
shellFails = true;
dom = await renderDom(createElement(MuseShell, { path: '/', center: null, load: shellLoad }), 'https://nod.example.test/?variant=web');
await dom.click(dom.document.querySelector('[data-testid="muse-tabbar"] [data-testid="muse-nav-item-menu"]'));
await dom.settle();
assert.ok(dom.one('muse-more-sheet'));
assert.equal(dom.all('muse-more-space').length, 0);
assert.ok(dom.one('muse-more-settings'));
await dom.done();
const { MuseCenter } = await import('../../src/web/muse/wiring.tsx');
const cases = [
  ['/spaces', 'muse-spaces'],
  ['/spaces/new', 'muse-space-create'],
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
assert.equal(dom.document.querySelector('.muse-empty-state'), null, '這些路由不再是空白佔位');
await dom.done();
console.log('probe web spaces ok');
TS
probe probe.ts
muse_regression
no_comments src/web/muse/spaces/spaces-page.tsx
if grep -n "dangerouslySetInnerHTML" src/web/muse/spaces/spaces-page.tsx; then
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
