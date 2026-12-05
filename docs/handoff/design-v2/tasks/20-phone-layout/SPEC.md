# 20 phone-layout：所有寬度都用手機版面（可切回桌面版面）

## 目標
使用者主要用手機，決定 Muse 以手機版面為準。桌面瀏覽器打開時也顯示手機版面：置中單欄、最大寬 430px、底部分頁列保留。桌面版面（72px 左導航＋370px 右面板）保留為可選，用設定切換。同時加上「變體」設定的讀寫（`app`／`web`，預設 `app`＝使用者手機 App 的樣子），本工單只把值掛到 DOM 上，app 變體的畫面由工單 21、22 實作。

## 前置
工單 01 已完成（`src/web/muse/menu/more-sheet.tsx` 存在，`shell.tsx` 已渲染「更多」面板）。

## 做法要點（已決定，不要改方案）

### 原理
現有手機樣式寫在 `@media (max-width: 640px)` 裡，只看視窗寬度。改成 CSS 容器查詢：在 `.muse-shell` 外面包一層 `.muse-frame` 當容器，手機樣式改看容器寬度。版面設為 `phone` 時把容器限制在 430px，手機樣式就在任何視窗寬度下生效；設為 `desktop` 時容器是全寬，行為和現在完全一樣（寬螢幕桌面版面、窄螢幕手機版面）。

### 新檔 `src/web/muse/layout.ts`
```ts
export type MuseLayout = 'phone' | 'desktop';
export type MuseVariant = 'web' | 'app';
export function museLayout(): MuseLayout
export function museVariant(): MuseVariant
export function setMuseLayout(value: MuseLayout): void
export function setMuseVariant(value: MuseVariant): void
```
- `museLayout()`：網址查詢參數 `layout` 是 `phone` 或 `desktop` 時，寫進 `localStorage['nod.muse.layout']` 並回傳它；否則讀 `localStorage['nod.muse.layout']`；值不是這兩者之一時回 `'phone'`。
- `museVariant()`：同樣規則，查詢參數 `variant`、鍵 `nod.muse.variant`、合法值 `web`／`app`、預設 `'app'`。
- `setMuseLayout(value)`：寫 `localStorage['nod.muse.layout']`。`setMuseVariant(value)`：寫 `localStorage['nod.muse.variant']`。
- 沒有 `window`（伺服器端或測試直接 import）或 `localStorage` 丟錯時，不可丟例外：讀取回預設值，寫入靜默略過。寫法比照既有的 `enabled.ts`。

### 新檔 `src/web/muse/layout.css`（由 `shell.tsx` import）
```css
.muse-frame {
  container: muse / inline-size;
  width: 100%;
  min-height: 100dvh;
}
.muse-frame[data-layout='phone'] {
  max-width: 430px;
  height: 100dvh;
  min-height: 0;
  margin-inline: auto;
  overflow: clip;
  contain: layout;
}
.muse-app-shell > .muse-frame {
  display: flex;
  min-height: 0;
  flex: 1;
  flex-direction: column;
}
.muse-frame > .muse-shell {
  min-height: 0;
  flex: 1;
}
```
`contain: layout` 不可省：底部分頁列與「更多」面板是 `position: fixed`，少了它就會以整個視窗為基準而橫跨全螢幕（設計階段用 Chrome 實測過：少了它分頁列寬 1440，加上後寬 430 且貼底）。這條只加在 `phone`，桌面版面的 fixed 元素行為不變。可以依實際需要調整其他細節，但驗收量的是下面「驗收會量的事」那幾項。

### 改 `src/web/muse/shell.tsx`
- 最外層改成 `<div data-testid="muse-frame" className="muse-frame" data-layout={layout} data-variant={variant}>`，裡面才是原本的 `<div data-testid="muse-shell" className="muse-shell">`（它的 testid、class 與內部結構都不變）。「更多」面板要留在 `.muse-frame` 裡面。
- `layout` 用 `useState(museLayout)`；`variant` 用 `museVariant()`。
- 左導航（`.muse-nav`）第二個區段最後加一顆 `<button type="button" data-testid="muse-layout-toggle" className="muse-nav-button">`，文字 `Phone layout`，點擊後 `setMuseLayout('phone')` 並更新 state。它只在桌面版面的寬螢幕看得到（因為手機樣式會把 `.muse-nav` 藏起來）。
- 傳 `onLayout` 給 `MuseMoreSheet`：呼叫 `setMuseLayout('desktop')`、更新 state、關閉面板。

### 改 `src/web/muse/menu/more-sheet.tsx`
- 新增選填 prop `onLayout?: () => void`。有給時，在 `Settings` 那顆之前加一顆 `<button type="button" data-testid="muse-more-layout">`，文字 `Desktop layout`，點擊呼叫 `onLayout()`。沒給就不渲染這顆。其他行為不變。

### 改 CSS：`@media` 寬度查詢換成容器查詢
- `src/web/muse/` 底下所有 CSS 檔（目前是 `tokens.css`、`library/library.css`，以及 01 新增的 `menu/more-sheet.css` 若有）裡的 `@media (max-width: 640px)` 一律改成 `@container muse (max-width: 640px)`，區塊內容不動。
- `tokens.css` 的 `.muse-app-shell > .muse-shell { … }` 那條規則改由上面 `layout.css` 的兩條取代（選擇器已經不成立）。
- 不改 `src/web/muse/` 以外的任何 CSS。

### 驗收會量的事（verify 用真的 Chrome 量版面）
| 版面設定 | 視窗寬 | 必須成立 |
|---|---|---|
| phone | 1440 | `.muse-shell` 寬 ≤ 430 且水平置中（左右留白差 ≤ 1px）；底部分頁列顯示、貼齊視窗底、左右不超出 `.muse-shell`；左導航與右面板不顯示 |
| phone | 390 | `.muse-shell` 寬 390；底部分頁列顯示、貼齊視窗底；左導航不顯示 |
| desktop | 1440 | `.muse-shell` 寬 1440；左導航與右面板顯示；底部分頁列不顯示 |
| desktop | 390 | 與 phone 390 相同（窄螢幕仍是手機樣式）|

中央內容很高（3000px）時，底部分頁列仍要貼齊視窗底，不可被推到畫面外。

## 不准做的事
- 不改 `src/web/app.tsx`、`src/web/styles.css`、`src/web/components/*`、`src/web/muse/nav.ts`、`routes.ts`、`wiring.tsx` 與既有測試檔。
- 不實作 app 變體的任何畫面（底部 5 圖示、頂部列、漢堡抽屜、Library 兩段切換都不做，那是工單 21、22）；本工單只輸出 `data-variant`，分頁列仍是 6 項。
- 不用 JavaScript 量視窗寬度來決定版面（不加 `matchMedia`、`resize` 監聽）。
- 不加依賴。不寫程式碼註解與 JSDoc。不 commit、不 push。
