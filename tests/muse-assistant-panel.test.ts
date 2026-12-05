import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test, { type TestContext } from 'node:test';
import { act, createElement, type ReactNode } from 'react';

function hookCssImports(t: TestContext) {
  const hooks = registerHooks({
    resolve(specifier, context, nextResolve) {
      if (!specifier.endsWith('.css') || !context.parentURL) return nextResolve(specifier, context);
      return {
        url: new URL(specifier, context.parentURL).href,
        format: 'module',
        shortCircuit: true,
      };
    },
    load(url, context, nextLoad) {
      if (!url.endsWith('.css')) return nextLoad(url, context);
      return { format: 'module', source: 'export default {};', shortCircuit: true };
    },
  });
  t.after(() => hooks.deregister());
}

async function renderDom(t: TestContext, node: ReactNode, url = 'https://nod.example.test/') {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url });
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

test('MuseAssistantPanel moves tab selection to the clicked tab', async (t) => {
  hookCssImports(t);
  const { MuseAssistantPanel } = await import('../src/web/muse/assistant-panel/index.tsx');
  const { document } = await renderDom(t, createElement(MuseAssistantPanel, { name: 'Pi' }));
  const tabList = document.querySelector('[data-testid="muse-assistant-tabs"]')!;
  const renderedTabs = [...tabList.querySelectorAll<HTMLElement>('[role="tab"]')];
  assert.equal(renderedTabs.length, 3);

  await act(async () => renderedTabs[1].click());

  assert.equal(renderedTabs[0].getAttribute('aria-selected'), 'false');
  assert.equal(renderedTabs[1].getAttribute('aria-selected'), 'true');
});
