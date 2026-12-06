import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { act, createElement, type ReactNode } from 'react';
import { MuseShell } from '../src/web/muse/shell.tsx';
import { museEnabled } from '../src/web/muse/enabled.ts';
import { musePrimaryNavItems, museSecondaryNavItems, museTabItems } from '../src/web/muse/nav.ts';
import { museExistingRoutes, museRoutes, museView } from '../src/web/muse/routes.ts';
import { MuseDesktopToolbar } from '../src/web/muse/toolbar.tsx';

async function renderDom(
  t: TestContext,
  node: ReactNode,
  url = 'https://nod.example.test/',
  prepare?: (window: Window) => void,
) {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url });
  prepare?.(dom.window as unknown as Window);
  const globals: Record<string, unknown> = {
    window: dom.window,
    document: dom.window.document,
    navigator: dom.window.navigator,
    HTMLElement: dom.window.HTMLElement,
    Element: dom.window.Element,
    Node: dom.window.Node,
    Event: dom.window.Event,
    MouseEvent: dom.window.MouseEvent,
    IS_REACT_ACT_ENVIRONMENT: true,
    requestAnimationFrame: (callback: FrameRequestCallback) => setTimeout(callback, 0),
    cancelAnimationFrame: (handle: number) => clearTimeout(handle),
  };
  const originals = new Map(
    Object.keys(globals).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]),
  );
  for (const [key, value] of Object.entries(globals))
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  const { createRoot } = await import('react-dom/client');
  const root = createRoot(dom.window.document.getElementById('root')!);
  t.after(async () => {
    await act(async () => root.unmount());
    dom.window.close();
    for (const [key, value] of originals)
      if (value) Object.defineProperty(globalThis, key, value);
      else Reflect.deleteProperty(globalThis, key);
  });
  await act(async () => root.render(node));
  return { document: dom.window.document, window: dom.window };
}

test('MuseShell renders slots and navigation in testid order', async (t) => {
  const { document } = await renderDom(
    t,
    createElement(MuseShell, {
      path: '/',
      center: createElement('div', null, 'Synthetic center'),
    }),
  );

  for (const id of ['muse-shell', 'muse-nav', 'muse-tabbar', 'muse-center'])
    assert.ok(document.querySelector(`[data-testid="${id}"]`), id);
  assert.equal(document.querySelector('[data-testid="muse-panel"]'), null);
  assert.equal(document.querySelector('[data-testid="muse-drawer"]'), null);

  const desktopOrder = [
    ...document.querySelectorAll('[data-testid="muse-nav"] [data-testid^="muse-nav-item-"]'),
  ].map((node) => node.getAttribute('data-testid'));
  assert.deepEqual(desktopOrder, [
    'muse-nav-item-chat',
    'muse-nav-item-search',
    'muse-nav-item-feed',
    'muse-nav-item-ideas',
    'muse-nav-item-goals',
    'muse-nav-item-library',
    'muse-nav-item-spaces',
    'muse-nav-item-create-space',
    'muse-nav-item-install-app',
    'muse-nav-item-settings',
  ]);
  const tabOrder = [
    ...document.querySelectorAll('[data-testid="muse-tabbar"] [data-testid^="muse-nav-item-"]'),
  ].map((node) => node.getAttribute('data-testid'));
  assert.deepEqual(tabOrder, [
    'muse-nav-item-chat',
    'muse-nav-item-feed',
    'muse-nav-item-ideas',
    'muse-nav-item-goals',
    'muse-nav-item-library',
  ]);
});

test('MuseShell web variant keeps the menu tab', async (t) => {
  const { document } = await renderDom(
    t,
    createElement(MuseShell, {
      path: '/',
      center: createElement('div', null, 'Synthetic center'),
    }),
    'https://nod.example.test/?variant=web',
  );
  const tabOrder = [
    ...document.querySelectorAll('[data-testid="muse-tabbar"] [data-testid^="muse-nav-item-"]'),
  ].map((node) => node.getAttribute('data-testid'));
  assert.deepEqual(tabOrder, [
    'muse-nav-item-chat',
    'muse-nav-item-feed',
    'muse-nav-item-ideas',
    'muse-nav-item-goals',
    'muse-nav-item-library',
    'muse-nav-item-menu',
  ]);
});

test('MuseShell renders optional panel and drawer only when supplied', async (t) => {
  const { document } = await renderDom(
    t,
    createElement(MuseShell, {
      path: '/',
      center: createElement('div', null, 'Synthetic center'),
      panel: createElement('div', null, 'Synthetic panel'),
      drawer: createElement('div', null, 'Synthetic drawer'),
    }),
  );
  assert.ok(document.querySelector('[data-testid="muse-panel"]'));
  assert.ok(document.querySelector('[data-testid="muse-drawer"]'));
});

test('museView routes navigation destinations without taking over existing pages', () => {
  assert.equal(museView('/'), 'chat');
  assert.equal(museView('/ideas'), 'ideas');
  assert.equal(museView('/apps'), null);
  assert.equal(museView('/settings'), null);
  const items = [...musePrimaryNavItems, ...museSecondaryNavItems, ...museTabItems];
  for (const item of items) {
    if (item.path !== '/') assert.ok(museRoutes[item.path], item.path);
    assert.ok(museView(item.path) !== null || museExistingRoutes.includes(item.path), item.path);
  }
});

test('museEnabled persists the query opt-in after navigation', async (t) => {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<!doctype html>', { url: 'https://nod.example.test/?muse=1' });
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    writable: true,
    value: dom.window,
  });
  t.after(() => {
    dom.window.close();
    if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow);
    else Reflect.deleteProperty(globalThis, 'window');
  });

  assert.equal(museEnabled(), true);
  dom.window.history.pushState(null, '', '/');
  assert.equal(museEnabled(), true);
  dom.window.localStorage.removeItem('nod.muse');
  assert.equal(museEnabled(), false);
});

test('Muse center keeps the desktop toolbar portal target', async (t) => {
  const { document } = await renderDom(
    t,
    createElement(MuseShell, {
      path: '/',
      center: createElement(MuseDesktopToolbar, null),
    }),
    'https://nod.example.test/?muse=1',
    (window) => {
      (window as unknown as { nodDesktop: unknown }).nodDesktop = {
        getSettings: async () => ({}),
      };
    },
  );

  const center = document.querySelector('[data-testid="muse-center"]')!;
  const toolbar = center.querySelector('[data-testid="muse-toolbar"]');
  assert.ok(toolbar);
  assert.ok(toolbar.querySelector('.desktop-toolbar-actions'));
});
