#!/usr/bin/env bash
set -e
. ${DESIGN_V2:-docs/handoff/design-v2}/lib/common.sh
cat > "$P/probe.ts" <<'TS'
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { hookAssetImports, renderDom } from './dom-probe.ts';
hookAssetImports();
const { MuseLibraryPage } = await import('../../src/web/muse/library/library-page.tsx');

const file = (space: string, path: string, kind: 'file' | 'media' = 'file') => {
  const name = path.split('/').at(-1)!;
  const ext = name.includes('.') ? name.split('.').at(-1)!.toLowerCase() : '';
  return { space, path, name, ext, size: 10, kind, updatedAt: '2026-01-02T03:04:05.000Z' };
};
const spaces = [
  { id: '_root', name: 'Home', files: 1, updatedAt: null },
  { id: 'alpha', name: 'Alpha <b>space</b>', files: 2, updatedAt: '2026-01-02T03:04:05.000Z' },
  { id: 'muse', name: 'muse', files: 2, updatedAt: null },
  { id: 'beta', name: 'beta', files: 0, updatedAt: null },
];
const docs = [
  file('alpha', 'notes/plan one.md'),
  file('muse', 'goals.json'),
  file('_root', 'README'),
  file('alpha', 'report.docx'),
];
const media = [file('alpha', 'clips/demo.mp4', 'media')];
let mode: 'ok' | 'unavailable' | 'error' | 'empty' | 'truncated' = 'ok';
const calls: string[] = [];
const load = (async (path: string) => {
  calls.push(path);
  if (mode === 'error') throw new Error('Synthetic library failure');
  if (path === '/api/muse/spaces')
    return { available: mode !== 'unavailable', spaces: mode === 'ok' || mode === 'truncated' ? spaces : [] };
  const url = new URL(path, 'https://nod.example.test');
  assert.equal(url.pathname, '/api/muse/library');
  if (mode === 'unavailable') return { available: false, files: [], truncated: false };
  if (mode === 'empty') return { available: true, files: [], truncated: false };
  const space = url.searchParams.get('space');
  const source = url.searchParams.get('kind') === 'media' ? media : docs;
  return {
    available: true,
    files: space ? source.filter((item) => item.space === space) : source,
    truncated: mode === 'truncated',
  };
}) as never;

let dom = await renderDom(createElement(MuseLibraryPage, { load, variant: 'app' }));
await dom.settle();
const rows = () => dom.all('muse-library-row');
const titles = () => rows().map((row) => `${row.getAttribute('data-kind')}:${row.textContent}`);
assert.equal(dom.one('muse-library-page')!.getAttribute('data-variant'), 'app');
assert.equal(dom.one('muse-library-category'), null, 'app 版沒有類別下拉');
const segments = () => dom.all('muse-library-segment');
assert.deepEqual(segments().map((item) => item.getAttribute('data-segment')), ['files', 'media']);
assert.deepEqual(segments().map((item) => item.getAttribute('aria-selected')), ['true', 'false']);
assert.equal(dom.one('muse-library-segments')!.getAttribute('role'), 'tablist');
assert.ok(calls.includes('/api/muse/spaces'));
assert.ok(calls.includes('/api/muse/library?kind=files'));
assert.deepEqual(rows().map((row) => row.getAttribute('data-kind')), ['space', 'space', 'file', 'file', 'file']);
assert.deepEqual(rows().slice(0, 2).map((row) => row.getAttribute('data-space')), ['alpha', 'beta']);
assert.ok(titles()[0].includes('Alpha <b>space</b>'), '空間名以純文字渲染');
assert.equal(dom.document.querySelector('[data-testid="muse-library-row"] b'), null);
assert.ok(rows()[0].textContent!.includes('Space'));
assert.ok(rows()[2].textContent!.includes('plan one.md') && rows()[2].textContent!.includes('MD'));
assert.ok(rows()[3].textContent!.includes('README') && rows()[3].textContent!.includes('File'));
assert.ok(rows()[4].textContent!.includes('report.docx') && rows()[4].textContent!.includes('DOCX'));
assert.equal(dom.document.body.textContent!.includes('goals.json'), false, 'muse 空間的檔不列');
assert.equal(rows().every((row) => row.querySelector('[data-testid="muse-library-row-more"]')), true);

assert.equal(dom.one('muse-library-row-menu'), null);
await dom.click(rows()[2].querySelector('[data-testid="muse-library-row-more"]'));
assert.equal(dom.all('muse-library-row-menu').length, 1);
assert.equal(
  rows()[2].querySelector('[data-testid="muse-library-file-download"]')!.getAttribute('href'),
  '/api/muse/library/file?space=alpha&path=notes%2Fplan%20one.md',
);
assert.ok(rows()[2].querySelector('[data-testid="muse-library-file-download"]')!.hasAttribute('download'));
await dom.click(rows()[2].querySelector('[data-testid="muse-library-file-copy"]'));
await dom.click(rows()[0].querySelector('[data-testid="muse-library-row-more"]'));
assert.equal(dom.all('muse-library-row-menu').length, 1, '同時最多開一個選單');
assert.ok(rows()[0].querySelector('[data-testid="muse-library-space-open"]'));
await dom.click(rows()[0].querySelector('[data-testid="muse-library-row-more"]'));
assert.equal(dom.one('muse-library-row-menu'), null, '再點一次關閉');

await dom.click(rows()[0].querySelector('[data-testid="muse-library-row-open"]'));
await dom.settle();
assert.ok(calls.includes('/api/muse/library?space=alpha&kind=files'));
assert.deepEqual(rows().map((row) => row.getAttribute('data-kind')), ['file', 'file']);
assert.ok(dom.one('muse-library-space-filter')!.textContent!.includes('Alpha <b>space</b>'));
await dom.click(dom.one('muse-library-space-filter'));
await dom.settle();
assert.equal(dom.one('muse-library-space-filter'), null);
assert.equal(rows().length, 5);

await dom.click(rows()[1].querySelector('[data-testid="muse-library-row-more"]'));
await dom.click(dom.one('muse-library-space-open'));
await dom.settle();
assert.ok(calls.includes('/api/muse/library?space=beta&kind=files'));
assert.equal(rows().length, 0);
assert.ok(dom.one('muse-library-empty'));
assert.ok(dom.one('muse-library-space-filter'));

await dom.click(segments()[1]);
await dom.settle();
assert.deepEqual(segments().map((item) => item.getAttribute('aria-selected')), ['false', 'true']);
assert.ok(calls.includes('/api/muse/library?kind=media'));
assert.equal(dom.one('muse-library-space-filter'), null, '切換段落清除空間篩選');
assert.deepEqual(rows().map((row) => row.getAttribute('data-kind')), ['file']);
assert.ok(rows()[0].textContent!.includes('demo.mp4') && rows()[0].textContent!.includes('MP4'));
await dom.done();

for (const [next, testid, text] of [
  ['unavailable', 'muse-library-unavailable', ''],
  ['error', 'muse-library-error', 'Synthetic library failure'],
  ['empty', 'muse-library-empty', ''],
] as const) {
  mode = next;
  dom = await renderDom(createElement(MuseLibraryPage, { load, variant: 'app' }));
  await dom.settle();
  assert.ok(dom.one(testid), testid);
  assert.ok(dom.one(testid)!.textContent!.includes(text));
  assert.equal(dom.all('muse-library-row').length, 0);
  assert.equal(
    ['muse-library-unavailable', 'muse-library-error', 'muse-library-empty', 'muse-library-loading'].filter((id) => dom.one(id)).length,
    1,
    '同一時間只顯示一個狀態',
  );
  await dom.done();
}
mode = 'truncated';
dom = await renderDom(createElement(MuseLibraryPage, { load, variant: 'app' }));
await dom.settle();
assert.ok(dom.one('muse-library-truncated'));
assert.equal(dom.all('muse-library-row').length, 5);
await dom.done();

mode = 'ok';
dom = await renderDom(createElement(MuseLibraryPage, { load }));
await dom.settle();
assert.equal(dom.one('muse-library-page')!.getAttribute('data-variant'), 'app', '沒給 variant 時用預設（app）');
assert.ok(dom.one('muse-library-segments'));
await dom.done();

dom = await renderDom(createElement(MuseLibraryPage, { load, variant: 'web' }));
await dom.settle();
assert.equal(dom.one('muse-library-page')!.getAttribute('data-variant'), 'web');
assert.ok(dom.one('muse-library-category'), 'web 版仍是類別下拉');
assert.equal(dom.one('muse-library-segments'), null);
await dom.done();
console.log('probe library app ok');
TS
probe probe.ts
muse_regression
no_width_media
no_comments src/web/muse/library/library-page.tsx
if grep -n "dangerouslySetInnerHTML" src/web/muse/library/library-page.tsx; then
  echo "verify: 不可用 dangerouslySetInnerHTML" >&2
  exit 1
fi
for f in src/web/muse/data.ts src/web/muse/layout.ts src/web/muse/wiring.tsx src/web/muse/shell.tsx src/server; do
  if ! git diff --quiet HEAD -- "$f"; then
    echo "verify: 不可改 $f" >&2
    exit 1
  fi
done
no_new_deps
static_checks
