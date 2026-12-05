#!/usr/bin/env bash
set -e
. ${DESIGN_V2:-docs/handoff/design-v2}/lib/common.sh
cat > "$P/probe.ts" <<'TS'
import assert from 'node:assert/strict';
import { createElement, useEffect } from 'react';
import { hookAssetImports, renderDom } from './dom-probe.ts';
hookAssetImports();
const { museRequest, museLoad, useMuseData } = await import('../../src/web/muse/data.ts');
assert.equal(typeof museLoad, 'function');

const sent: Array<[string, RequestInit | undefined]> = [];
const request = museRequest(async (path: string, options?: RequestInit) => {
  sent.push([path, options]);
  if (path === '/ok') return new Response(JSON.stringify({ value: 7 }), { status: 200 });
  if (path === '/empty') return new Response(null, { status: 204 });
  if (path === '/taken') return new Response(JSON.stringify({ error: 'Synthetic conflict' }), { status: 409 });
  if (path === '/plain') return new Response('not json', { status: 500 });
  return new Response(JSON.stringify({ other: true }), { status: 404 });
});
assert.deepEqual(await request('/ok', { method: 'POST', body: '{}' }), { value: 7 });
assert.deepEqual(sent[0], ['/ok', { method: 'POST', body: '{}' }]);
assert.equal(await request('/empty'), undefined);
await assert.rejects(request('/taken'), /Synthetic conflict/);
await assert.rejects(request('/plain'), /Request failed \(500\)/);
await assert.rejects(request('/missing'), /Request failed \(404\)/);

const seen: Array<{ data: unknown; error: unknown; loading: boolean }> = [];
let refresh = () => {};
function Probe({ path, load }: { path: string | null; load: (path: string) => Promise<unknown> }) {
  const state = useMuseData<{ path: string }>(path, load as never);
  useEffect(() => {
    refresh = state.refresh;
  });
  seen.push({ data: state.data, error: state.error, loading: state.loading });
  return createElement(
    'output',
    { 'data-testid': 'probe', 'data-loading': String(state.loading), 'data-error': state.error ?? '' },
    state.data ? state.data.path : '',
  );
}
const calls: string[] = [];
let fail: 'no' | 'reject' | 'throw' | 'string' = 'no';
let delay = 0;
const load = (path: string) => {
  calls.push(path);
  if (fail === 'throw') throw new Error('Synthetic sync failure');
  if (fail === 'reject') return Promise.reject(new Error('Synthetic async failure'));
  if (fail === 'string') return Promise.reject('plain string failure');
  return new Promise((resolve) => setTimeout(() => resolve({ path: `${path}#${calls.length}` }), delay));
};
const rejections: unknown[] = [];
process.on('unhandledRejection', (reason) => rejections.push(reason));

let dom = await renderDom(createElement(Probe, { path: '/a', load }));
assert.equal(seen[0].loading, true, '第一次渲染就要是 loading');
await dom.settle();
const out = () => dom.one('probe')!;
assert.equal(out().textContent, '/a#1');
assert.equal(out().getAttribute('data-loading'), 'false');
assert.equal(out().getAttribute('data-error'), '');
assert.deepEqual(calls, ['/a']);
const { act } = await import('react');
await act(async () => refresh());
await dom.settle();
assert.equal(out().textContent, '/a#2');
assert.deepEqual(calls, ['/a', '/a']);
assert.equal(
  seen.some((entry) => entry.loading && (entry.data as { path?: string } | undefined)?.path === '/a#1'),
  true,
  '重新載入期間要保留舊資料',
);

fail = 'reject';
await act(async () => refresh());
await dom.settle();
assert.equal(out().getAttribute('data-error'), 'Synthetic async failure');
assert.equal(out().getAttribute('data-loading'), 'false');
fail = 'throw';
await act(async () => refresh());
await dom.settle();
assert.equal(out().getAttribute('data-error'), 'Synthetic sync failure');
fail = 'string';
await act(async () => refresh());
await dom.settle();
assert.equal(out().getAttribute('data-error'), 'plain string failure');
fail = 'no';
await act(async () => refresh());
await dom.settle();
assert.equal(out().getAttribute('data-error'), '');
await dom.done();

calls.length = 0;
dom = await renderDom(createElement(Probe, { path: null, load }));
await dom.settle();
assert.deepEqual(calls, [], 'path 為 null 不載入');
assert.equal(dom.one('probe')!.getAttribute('data-loading'), 'false');
await dom.done();

calls.length = 0;
delay = 80;
function Switcher() {
  const state = useMuseData<{ path: string }>(globalThis.__probePath as string, load as never);
  return createElement('output', { 'data-testid': 'switch' }, state.data ? state.data.path : '');
}
declare global {
  var __probePath: string;
  var __rerender: () => void;
}
globalThis.__probePath = '/slow';
const { useState } = await import('react');
function Host() {
  const [, bump] = useState(0);
  globalThis.__rerender = () => bump((value) => value + 1);
  return createElement(Switcher);
}
dom = await renderDom(createElement(Host));
delay = 0;
globalThis.__probePath = '/fast';
await act(async () => globalThis.__rerender());
await dom.settle(200);
assert.equal(dom.one('switch')!.textContent!.startsWith('/fast#'), true, '舊請求的結果不可蓋掉新 path 的資料');
await dom.done();
await new Promise((resolve) => setTimeout(resolve, 150));
assert.deepEqual(rejections, [], '不可有未處理的 rejection');
console.log('probe data hook ok');
TS
probe probe.ts
muse_regression
no_comments src/web/muse/data.ts
if ! git diff --quiet HEAD -- src/web/lib; then
  echo "verify: 不可改 src/web/lib" >&2
  exit 1
fi
no_new_deps
static_checks
