import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test, { type TestContext } from 'node:test';
import { act, createElement, type ReactNode } from 'react';
import { MuseShell } from '../src/web/muse/shell.tsx';
import { museView } from '../src/web/muse/routes.ts';

function hookAssetImports(t: TestContext) {
  const hooks = registerHooks({
    load(url, context, nextLoad) {
      try {
        return nextLoad(url, context);
      } catch (error) {
        if (
          typeof error === 'object' &&
          error !== null &&
          'code' in error &&
          error.code === 'ERR_UNKNOWN_FILE_EXTENSION'
        )
          return { format: 'module', source: 'export default {};', shortCircuit: true };
        throw error;
      }
    },
  });
  t.after(() => hooks.deregister());
}

async function renderDom(t: TestContext, node: ReactNode) {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<!doctype html><div id="root"></div>', {
    url: 'https://nod.example.test/',
  });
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
  const render = async (next: ReactNode) => {
    await act(async () => root.render(next));
  };
  t.after(async () => {
    await act(async () => root.unmount());
    dom.window.close();
    for (const [key, value] of originals)
      if (value) Object.defineProperty(globalThis, key, value);
      else Reflect.deleteProperty(globalThis, key);
  });
  await render(node);
  return { document: dom.window.document, window: dom.window, render };
}

function museCenterProps(path: string) {
  return {
    path,
    chat: createElement('div', { 'data-testid': 'synthetic-chat' }, 'Synthetic chat'),
    workspaceMain: createElement(
      'div',
      { 'data-testid': 'synthetic-workspace' },
      'Synthetic workspace',
    ),
  };
}

test('MuseCenter renders the wired component for each Muse route', async (t) => {
  hookAssetImports(t);
  const { MuseCenter } = await import('../src/web/muse/wiring.tsx');
  const cases = [
    ['/', 'muse-chat-header'],
    ['/feed', 'muse-feed-stream'],
    ['/ideas', 'muse-ideas-list'],
    ['/goals', 'muse-empty-goals'],
    ['/library', 'muse-library-content'],
  ] as const;
  const { document } = await renderDom(
    t,
    createElement(
      'div',
      null,
      cases.map(([path]) =>
        createElement(
          'section',
          { key: path, 'data-route': path },
          createElement(MuseCenter, museCenterProps(path)),
        ),
      ),
    ),
  );

  for (const [path, testid] of cases) {
    const route = document.querySelector(`[data-route="${path}"]`);
    assert.ok(route?.querySelector(`[data-testid="${testid}"]`), `${path} renders ${testid}`);
    assert.ok(
      route?.querySelector('[data-testid="synthetic-workspace"]'),
      `${path} keeps workspaceMain`,
    );
    assert.ok(route?.querySelector('[data-testid="synthetic-chat"]'), `${path} keeps chat mounted`);
  }
  const chatStream = document.querySelector('[data-route="/"] [data-testid="muse-chat-stream"]');
  assert.ok(chatStream?.querySelector('[data-testid="synthetic-chat"]'));
});

test('MuseCenter keeps the same chat DOM node across route changes', async (t) => {
  hookAssetImports(t);
  const { MuseCenter } = await import('../src/web/muse/wiring.tsx');
  const { document, render } = await renderDom(t, createElement(MuseCenter, museCenterProps('/')));
  const before = document.querySelector('[data-testid="synthetic-chat"]');
  assert.ok(before);

  await render(createElement(MuseCenter, museCenterProps('/feed')));

  const after = document.querySelector('[data-testid="synthetic-chat"]');
  assert.ok(document.querySelector('[data-testid="muse-feed-stream"]'));
  assert.ok(after?.isSameNode(before));
  assert.equal(after?.isConnected, true);
});

test('MuseCenter mounts the mobile actions target', async (t) => {
  hookAssetImports(t);
  const { MuseCenter } = await import('../src/web/muse/wiring.tsx');
  const { document } = await renderDom(t, createElement(MuseCenter, museCenterProps('/feed')));

  assert.ok(document.querySelector('[data-testid="muse-mobile-actions"]'));
});

test('MuseCenter renders the search page directly inside the shell center', async (t) => {
  hookAssetImports(t);
  const { MuseCenter } = await import('../src/web/muse/wiring.tsx');
  const { document } = await renderDom(
    t,
    createElement(MuseShell, {
      path: '/search',
      center: createElement(MuseCenter, museCenterProps('/search')),
    }),
  );

  const search = document.querySelector('[data-testid="muse-search"]');
  assert.ok(search);
  assert.equal(document.querySelector('.muse-empty-state'), null);
});

test('Muse wiring fills the shell drawer and panel slots', async (t) => {
  hookAssetImports(t);
  const { MuseDrawer, MusePanel } = await import('../src/web/muse/wiring.tsx');
  const { document } = await renderDom(
    t,
    createElement(MuseShell, {
      path: '/',
      center: createElement('div', null, 'Synthetic center'),
      drawer: createElement(MuseDrawer),
      panel: createElement(MusePanel),
    }),
  );

  assert.ok(
    document.querySelector('[data-testid="muse-drawer"] [data-testid="muse-empty-side-chats"]'),
  );
  assert.ok(
    document.querySelector('[data-testid="muse-panel"] [data-testid="muse-assistant-avatar"]'),
  );
  assert.ok(document.querySelector('[data-testid="muse-panel"] [data-testid="muse-empty-status"]'));
});

test('museView gives the six Muse-controlled paths distinct views', () => {
  const paths = ['/', '/feed', '/ideas', '/goals', '/library', '/search'];
  const views = paths.map((path) => museView(path));
  assert.deepEqual(views, ['chat', 'feed', 'ideas', 'goals', 'library', 'search']);
  assert.equal(new Set(views).size, paths.length);
});
