import { registerHooks } from 'node:module';
import { act, type ReactNode } from 'react';

export function hookAssetImports() {
  registerHooks({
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
}

export async function renderDom(node: ReactNode, url = 'https://nod.example.test/') {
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
    PopStateEvent: dom.window.PopStateEvent,
    IS_REACT_ACT_ENVIRONMENT: true,
    requestAnimationFrame: (callback: FrameRequestCallback) => setTimeout(callback, 0),
    cancelAnimationFrame: (handle: number) => clearTimeout(handle),
  };
  for (const [key, value] of Object.entries(globals))
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  const { createRoot } = await import('react-dom/client');
  const root = createRoot(dom.window.document.getElementById('root')!);
  await act(async () => root.render(node));
  const settle = async (ms = 30) => {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, ms));
    });
  };
  const click = async (element: Element | null | undefined) => {
    if (!element) throw new Error('click target not found');
    await act(async () => {
      element.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true }));
    });
    await settle();
  };
  const type = async (element: Element | null | undefined, value: string) => {
    if (!element) throw new Error('input target not found');
    const proto =
      element instanceof dom.window.HTMLTextAreaElement
        ? dom.window.HTMLTextAreaElement.prototype
        : dom.window.HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')!.set!;
    await act(async () => {
      setter.call(element, value);
      element.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
    });
  };
  const submit = async (form: Element | null | undefined) => {
    if (!form) throw new Error('form not found');
    await act(async () => {
      form.dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));
    });
    await settle();
  };
  const all = (testid: string) => [
    ...dom.window.document.querySelectorAll(`[data-testid="${testid}"]`),
  ];
  const one = (testid: string) => dom.window.document.querySelector(`[data-testid="${testid}"]`);
  const done = async () => {
    await act(async () => root.unmount());
    dom.window.close();
  };
  return { document: dom.window.document, window: dom.window, settle, click, type, submit, all, one, done };
}
