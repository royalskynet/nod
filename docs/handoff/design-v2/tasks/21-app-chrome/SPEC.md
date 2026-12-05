# 21 app-chrome：app 變體的頂部列、5 分頁膠囊列與漢堡抽屜

## 目標
使用者決定最後呈現以手機 App 為準（依他貼的實機截圖）。變體設定為 `app`（工單 20 的預設值）時，手機版面改成：
- 頂部列：左邊圓形漢堡鈕、中間圓形頭像加名稱膠囊、右邊圓形動作鈕（依頁面而定）。
- 底部：浮動的膠囊形分頁列，5 個圖示（Chat、Feed、Ideas、Goals、Library），沒有「更多」。選中的那格有深色圓角底。
- 漢堡鈕打開左側抽屜，裡面放原本只在桌面左導航才有的 Search、Spaces、Create space、Install app、Settings，以及版面與變體的切換。

變體設定為 `web` 時維持現狀（6 項分頁列＋「更多」面板）。

## 前置
工單 01（`menu/more-sheet.tsx`）與 20（`layout.ts`、`.muse-frame`、容器查詢）已完成。

## 做法要點（已決定，不要改方案）

### 改 `src/web/muse/nav.ts`（只新增，不改既有三個陣列）
```ts
export const museAppTabItems = [chat, feed, ideas, goals, library] // 五項
```
key、path、label、testid 與 `museTabItems` 的同名項相同。圖示從 `src/web/components/icons.tsx` 既有的挑最接近截圖的（Chat 對話泡泡、Feed 報紙或清單、Ideas 燈泡、Goals 打勾方框、Library 四格）；沒有合適的就沿用原圖示，不新增圖示。

### 新檔 `src/web/muse/app-chrome/top-bar.tsx`
```ts
export type MuseTopAction = 'more' | 'filter';
export function museTopAction(path: string): MuseTopAction | null
export function MuseTopBar(props: {
  path: string; name: string; avatar?: string;
  menuOpen: boolean; onMenu: () => void;
  onAction?: (kind: MuseTopAction) => void;
})
```
- `museTopAction`：path 是 `/library` 或 `/goals`（或其子路徑）回 `'more'`；`/feed`（或其子路徑）回 `'filter'`；其他回 `null`。
- 結構：`<header data-testid="muse-topbar" className="muse-topbar">`，內含
  - `<button type="button" data-testid="muse-topbar-menu" aria-label="Menu" aria-haspopup="dialog" aria-expanded={menuOpen}>`，點擊呼叫 `onMenu`
  - `<div data-testid="muse-topbar-identity">`：有 `avatar` 時 `<img data-testid="muse-topbar-avatar" alt="">`，沒有時 `<span data-testid="muse-topbar-avatar" aria-hidden="true">` 顯示 name 的第一個字元；下面是 `<span data-testid="muse-topbar-name">{name}</span>`
  - `museTopAction(path)` 不是 null 時：`<button type="button" data-testid="muse-topbar-action" data-kind="more|filter" aria-label="More options|Filter feed">`；沒給 `onAction` 時 `disabled`，有給時點擊呼叫 `onAction(kind)`。是 null 時不渲染這顆（但要留等寬的空位，讓頭像保持置中）。
- 截圖上這顆動作鈕點開的內容未確認，所以本工單只做按鈕本身。

### 新檔 `src/web/muse/app-chrome/nav-drawer.tsx`
```ts
export function MuseNavDrawer(props: {
  open: boolean; onClose: () => void;
  layout: MuseLayout;
  onLayout: (next: MuseLayout) => void;
  onVariant: (next: MuseVariant) => void;
  children?: ReactNode;
})
```
- `open` 為 false 回 `null`。
- 結構：`<div data-testid="muse-navdrawer-backdrop">`（點擊 `onClose`）與 `<div data-testid="muse-navdrawer" role="dialog" aria-modal="true" aria-label="Menu">`；在抽屜上按 `Escape` 呼叫 `onClose`。
- 項目都是 `<button type="button">`，順序與 testid：
  1. `muse-navdrawer-item-search`（`musePrimaryNavItems` 裡 key 為 `search` 的那項）
  2. `museSecondaryNavItems` 的四項，依序 `muse-navdrawer-item-spaces`、`-create-space`、`-install-app`、`-settings`
  - 以上點擊都是 `navigate(item.path)` 後 `onClose()`；文字用 item 的 label。
  3. 有 `children` 時，`<div data-testid="muse-navdrawer-rooms">{children}</div>`
  4. `muse-navdrawer-layout`：`layout` 是 `phone` 時文字 `Desktop layout`、點擊 `onLayout('desktop')`；是 `desktop` 時文字 `Phone layout`、點擊 `onLayout('phone')`
  5. `muse-navdrawer-variant`：文字 `Web style`，點擊 `onVariant('web')`
- 樣式：固定在左側、寬約 300px（不超過容器寬的 85%）、全高、可捲動。

### 改 `src/web/muse/menu/more-sheet.tsx`
新增選填 prop `onVariant?: () => void`。有給時，在 `muse-more-layout` 那顆之後加 `<button type="button" data-testid="muse-more-variant">App style</button>`，點擊呼叫 `onVariant()`。沒給就不渲染。

### 改 `src/web/muse/shell.tsx`
- `MuseShell` 新增選填 props：`name?: string`（預設 `'Nod'`）、`avatar?: string`、`onTopAction?: (kind: MuseTopAction) => void`。
- 變體改成 state：`useState(museVariant)`；切換時呼叫 `setMuseVariant` 並更新 state（`data-variant` 跟著變）。
- 變體是 `app` 時：
  - 在 `.muse-shell` 內、`.muse-main` 之前渲染 `<MuseTopBar>`。
  - 分頁列渲染 `museAppTabItems`（5 顆），不渲染 `muse-nav-item-menu`，也不渲染「更多」面板。
  - 渲染 `<MuseNavDrawer>`（放在 `.muse-frame` 內），`children` 傳入既有的 `drawer` prop 內容；`onLayout`、`onVariant` 都是「寫設定、更新 state、關閉抽屜」。
- 變體是 `web` 時：與工單 20 完成時相同，另外傳 `onVariant` 給 `MuseMoreSheet`（切回 `app`、關閉面板）。不渲染頂部列與抽屜。
- 既有的 `.muse-nav`、`.muse-drawer`、`.muse-panel` 結構不變。

### 新檔 `src/web/muse/app-chrome/app-chrome.css`（由 `shell.tsx` import）
- `.muse-topbar` 預設 `display: none`。只有在 `@container muse (max-width: 640px)` 內、且 `.muse-frame[data-variant='app']` 時顯示：三欄（左鈕、置中身分、右鈕或等寬空位），按鈕是圓形（約 44px）。
- 同樣條件下的 `.muse-tabbar`：浮動膠囊。左右各離容器邊緣至少 12px、離底部至少 8px（加上 `env(safe-area-inset-bottom)`）、`border-radius: 999px`、5 欄；`.muse-nav-label` 用視覺隱藏（文字留給螢幕閱讀器，不可 `display: none` 掉按鈕的可及名稱）；`aria-current="page"` 的那顆有深色圓角底。
- 內容區要扣掉頂部列的高度；可捲動的內容底部要留至少「分頁列高度＋24px」的空白，最後一列才不會被膠囊蓋住。
- 只用 `tokens.css` 既有變數。寬度條件一律寫 `@container muse (…)`。

### 驗收會量的事（verify 用真的 Chrome 量，視窗高 800）
| 變體 | 版面 | 視窗寬 | 必須成立 |
|---|---|---|---|
| app | phone | 390、1440 | 頂部列顯示且在 `.muse-shell` 範圍內、貼頂（top ≤ 60）；漢堡在身分區左邊、身分區水平置中（誤差 ≤ 24px）；分頁列顯示、左右各內縮 ≥ 8px、底部離視窗底 4–60px、高度 ≤ 90px |
| web | phone | 390 | 頂部列不顯示；分頁列貼齊視窗底、左右貼齊 |
| app | desktop | 1440 | 頂部列不顯示；左導航顯示；分頁列不顯示 |

### 改 `tests/muse-shell.test.ts`（既有測試寫死了舊的預設行為，只准改這一處）
`MuseShell renders slots and navigation in testid order` 這個測試目前預期分頁列有 6 項（含 `muse-nav-item-menu`）。預設變體改成 `app` 後，把它的預期改成 5 項（不含 menu）；另外新增一個測試，用網址 `https://nod.example.test/?variant=web` 渲染，預期 6 項且含 `muse-nav-item-menu`。其他測試不動。

## 不准做的事
- 不改 `src/web/app.tsx`（所以頭像與名稱暫時是預設值 `Nod`，接真的助理名稱是之後的事）、`routes.ts`、`wiring.tsx`、`layout.ts`、`layout.css`、`tokens.css`；測試檔只准照上一節改 `tests/muse-shell.test.ts`，其他測試檔不動。
- 不新增圖示、不把截圖裡的任何文字或圖片放進程式碼或測試。
- 不做動作鈕點開後的選單、不做通話或邀請。
- 不加依賴。不寫程式碼註解與 JSDoc。不 commit、不 push。
