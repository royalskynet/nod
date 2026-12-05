#!/usr/bin/env bash
set -e
. ${DESIGN_V2:-docs/handoff/design-v2}/lib/common.sh
cat > "$P/probe.ts" <<'TS'
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { hookAssetImports, renderDom } from './dom-probe.ts';
hookAssetImports();
const { MuseLibraryPage } = await import('../../src/web/muse/library/library-page.tsx');
const file = (space: string, path: string, kind: 'file' | 'media') => ({
  space,
  path,
  name: path.split('/').at(-1)!,
  ext: path.split('.').at(-1)!.toLowerCase(),
  size: 1234,
  kind,
  updatedAt: '2026-12-03T10:00:00.000Z',
});
const special = 'deep/報告 1.md';
const calls: string[] = [];
let mode: 'ok' | 'error' | 'unavailable' | 'empty' | 'truncated' | 'nomuse' = 'ok';
const load = async <T,>(path: string): Promise<T> => {
  calls.push(path);
  if (mode === 'error') throw new Error('Synthetic library failure');
  if (path === '/api/muse/spaces')
    return {
      available: mode !== 'unavailable',
      spaces:
        mode === 'unavailable' || mode === 'empty'
          ? []
          : [
              { id: '_root', name: 'Home', files: 1, updatedAt: null },
              ...(mode === 'nomuse' ? [] : [{ id: 'muse', name: 'muse', files: 2, updatedAt: '2026-12-04T10:00:00.000Z' }]),
              { id: 'shared', name: 'shared', files: 3, updatedAt: '2026-12-03T10:00:00.000Z' },
            ],
    } as T;
  const query = new URLSearchParams(path.split('?')[1]);
  const space = query.get('space');
  if (mode === 'unavailable') return { available: false, files: [], truncated: false } as T;
  if (mode === 'empty') return { available: true, files: [], truncated: false } as T;
  const all =
    query.get('kind') === 'media'
      ? [
          file('shared', 'pic.PNG', 'media'),
          file('shared', 'clip.mp4', 'media'),
          file('_root', 'talk.mp3', 'media'),
          file('shared', 'photo.jpeg', 'media'),
        ]
      : [
          file('_root', 'note.txt', 'file'),
          file('shared', 'a.md', 'file'),
          file('shared', special, 'file'),
          file('muse', 'goals.json', 'file'),
          file('muse', 'ideas.json', 'file'),
        ];
  return {
    available: true,
    files: space ? all.filter((entry) => entry.space === space) : all,
    truncated: mode === 'truncated',
  } as T;
};
const mount = async () => {
  calls.length = 0;
  const dom = await renderDom(createElement(MuseLibraryPage, { load }));
  await dom.settle();
  return dom;
};
type Dom = Awaited<ReturnType<typeof mount>>;
const names = (dom: Dom) => dom.all('muse-library-file').map((node) => node.querySelector('h2,h3,strong,[data-name]')?.textContent ?? node.textContent);
const choose = async (dom: Dom, category: string) => {
  await dom.click(dom.one('muse-library-category'));
  assert.ok(dom.one('muse-library-category-menu'), '下拉要打開');
  await dom.click(
    dom.document.querySelector(`[data-testid="muse-library-category-option"][data-category="${category}"]`),
  );
  assert.equal(dom.one('muse-library-category-menu'), null, '選了要關閉下拉');
};
const has = (dom: Dom, text: string) => dom.all('muse-library-file').some((node) => node.textContent!.includes(text));

let dom = await mount();
assert.ok(calls.includes('/api/muse/spaces'));
assert.ok(dom.one('muse-library-content'));
assert.ok(dom.one('muse-library-nav'));
assert.ok(dom.one('muse-library-controls'));
assert.ok(dom.one('muse-library-category')!.textContent!.includes('Spaces'));
assert.equal(dom.one('muse-library-category')!.getAttribute('aria-expanded'), 'false');
assert.equal(dom.one('muse-library-category-menu'), null);
assert.deepEqual(dom.all('muse-library-space-card').map((node) => node.getAttribute('data-space')), ['_root', 'muse', 'shared']);
assert.ok(dom.all('muse-library-space-card')[0].textContent!.includes('Home'));
assert.equal(dom.all('muse-library-file').length, 0);
assert.equal(calls.some((path) => path.startsWith('/api/muse/library')), false, '空間類別不需要載入檔案');
assert.deepEqual(
  dom.all('muse-library-nav-option').map((node) => node.getAttribute('data-category')),
  ['spaces', 'documents', 'images', 'videos', 'podcasts', 'system'],
);

await dom.click(dom.one('muse-library-category'));
assert.equal(dom.one('muse-library-category')!.getAttribute('aria-expanded'), 'true');
const menu = dom.one('muse-library-category-menu')!;
assert.deepEqual(
  [...menu.querySelectorAll('[data-testid="muse-library-category-option"]')].map((node) => node.getAttribute('data-category')),
  ['spaces', 'documents', 'images', 'videos', 'podcasts', 'system'],
);
for (const text of ['Files', 'Spaces', 'Documents', 'Media', 'Images', 'Videos', 'Podcasts', 'System files'])
  assert.ok(menu.textContent!.includes(text), text);
await dom.click(menu.querySelector('[data-category="documents"]'));
assert.equal(dom.one('muse-library-category-menu'), null);
assert.ok(dom.one('muse-library-category')!.textContent!.includes('Documents'));
assert.equal(calls.at(-1), '/api/muse/library?kind=files');
assert.equal(dom.all('muse-library-file').length, 3, '文件類別要排除 muse 空間的檔');
assert.ok(has(dom, 'note.txt'));
assert.ok(has(dom, 'Home/note.txt'));
assert.equal(has(dom, 'goals.json'), false);
assert.equal(dom.all('muse-library-space-card').length, 0);
assert.equal(dom.one('muse-library-file-menu'), null);

await dom.click(dom.all('muse-library-file-more')[2]);
assert.equal(dom.all('muse-library-file-menu').length, 1);
assert.equal(
  dom.one('muse-library-file-download')!.getAttribute('href'),
  `/api/muse/library/file?space=shared&path=${encodeURIComponent(special)}`,
);
assert.ok(dom.one('muse-library-file-download')!.hasAttribute('download'));
await dom.click(dom.one('muse-library-file-copy'));
await dom.click(dom.all('muse-library-file-more')[1]);
assert.equal(dom.all('muse-library-file-menu').length, 1);
assert.equal(dom.one('muse-library-file-download')!.getAttribute('href'), '/api/muse/library/file?space=shared&path=a.md');
await dom.click(dom.all('muse-library-file-more')[1]);
assert.equal(dom.all('muse-library-file-menu').length, 0);

await choose(dom, 'images');
assert.equal(calls.at(-1), '/api/muse/library?kind=media');
assert.equal(dom.all('muse-library-file').length, 2);
assert.ok(has(dom, 'pic.PNG') && has(dom, 'photo.jpeg'));
await choose(dom, 'videos');
assert.equal(dom.all('muse-library-file').length, 1);
assert.ok(has(dom, 'clip.mp4'));
await choose(dom, 'podcasts');
assert.equal(dom.all('muse-library-file').length, 1);
assert.ok(has(dom, 'talk.mp3'));
await choose(dom, 'system');
assert.equal(calls.at(-1), '/api/muse/library?space=muse&kind=files');
assert.equal(dom.all('muse-library-file').length, 2);
assert.ok(has(dom, 'goals.json'));

await choose(dom, 'spaces');
await dom.click(dom.document.querySelector('[data-testid="muse-library-space-card"][data-space="shared"]'));
assert.equal(calls.at(-1), '/api/muse/library?space=shared&kind=files');
assert.ok(dom.one('muse-library-category')!.textContent!.includes('Documents'));
assert.equal(dom.all('muse-library-file').length, 2);
assert.ok(dom.one('muse-library-space-filter')!.textContent!.includes('shared'));
await dom.click(dom.one('muse-library-space-filter'));
assert.equal(calls.at(-1), '/api/muse/library?kind=files');
assert.equal(dom.one('muse-library-space-filter'), null);
assert.equal(dom.all('muse-library-file').length, 3);

await dom.click(dom.document.querySelector('[data-testid="muse-library-nav-option"][data-category="videos"]'));
assert.ok(dom.one('muse-library-category')!.textContent!.includes('Videos'));
assert.equal(dom.all('muse-library-file').length, 1);
await dom.click(dom.one('muse-library-create'));
assert.equal(dom.window.location.pathname, '/spaces/new');
await dom.done();
void names;

mode = 'nomuse';
dom = await mount();
const before = calls.length;
await choose(dom, 'system');
assert.ok(dom.one('muse-library-empty'));
assert.equal(calls.slice(before).some((path) => path.includes('space=muse')), false, '沒有 muse 空間時不發請求');
await dom.done();

mode = 'empty';
dom = await mount();
assert.ok(dom.one('muse-library-empty'));
assert.equal(dom.all('muse-library-space-card').length, 0);
await choose(dom, 'documents');
assert.ok(dom.one('muse-library-empty'));
await dom.done();

mode = 'unavailable';
dom = await mount();
assert.ok(dom.one('muse-library-unavailable'));
assert.equal(dom.one('muse-library-empty'), null);
await dom.done();

mode = 'error';
dom = await mount();
assert.ok(dom.one('muse-library-error')!.textContent!.includes('Synthetic library failure'));
assert.equal(dom.one('muse-library-empty'), null);
await dom.done();

mode = 'truncated';
dom = await mount();
await choose(dom, 'documents');
assert.ok(dom.one('muse-library-truncated'));
await dom.done();

const { MuseCenter } = await import('../../src/web/muse/wiring.tsx');
dom = await renderDom(createElement(MuseCenter, { path: '/library', chat: null, workspaceMain: null }));
await dom.settle(200);
assert.ok(dom.one('muse-library-category'), '/library 預設要渲染 MuseLibraryPage');
assert.ok(dom.one('muse-library-content'));
await dom.done();
dom = await renderDom(
  createElement(MuseCenter, {
    path: '/library',
    chat: null,
    workspaceMain: null,
    libraryContent: createElement('div', { 'data-testid': 'synthetic-library' }),
  }),
);
assert.ok(dom.one('synthetic-library'));
assert.equal(dom.one('muse-library-category'), null);
await dom.done();
const { MuseLibraryPage: VariantPage } = await import('../../src/web/muse/library/library-page.tsx');
const variantLoad = (async (path: string) => (path.startsWith('/api/muse/spaces') ? { available: true, spaces: [] } : { available: true, files: [], truncated: false })) as never;
for (const variant of ['web', 'app'] as const) {
  dom = await renderDom(createElement(VariantPage, { load: variantLoad, variant }));
  await dom.settle();
  assert.equal(dom.one('muse-library-page')!.getAttribute('data-variant'), 'web', `variant=${variant} 目前一律渲染 web 版`);
  assert.ok(dom.one('muse-library-category'), `variant=${variant} 要有類別下拉`);
  await dom.done();
}
dom = await renderDom(createElement(VariantPage, { load: variantLoad }));
await dom.settle();
assert.equal(dom.one('muse-library-page')!.getAttribute('data-variant'), 'web');
await dom.done();
console.log('probe web library ok');
TS
probe probe.ts
muse_regression
no_comments src/web/muse/library/library-page.tsx
if ! git diff --quiet HEAD -- src/web/muse/data.ts; then
  echo "verify: 不可改 src/web/muse/data.ts" >&2
  exit 1
fi
if grep -n "dangerouslySetInnerHTML" src/web/muse/library/library-page.tsx; then
  echo "verify: 不可用 dangerouslySetInnerHTML" >&2
  exit 1
fi
no_width_media
no_new_deps
static_checks
