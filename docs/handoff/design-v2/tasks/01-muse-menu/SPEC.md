# 01 muse-menu：手機底部「更多」改成從底部升起的面板

## 目標
手機版底部分頁列第六項「更多」不再導到空白的 `/menu` 頁，而是打開一個從底部升起的面板（依真站 web 觀察 `observation-v2.md` 第 1 節）。

這個面板屬於 `web` 變體（真站在瀏覽器 390px 的樣子）。使用者之後決定預設用 `app` 變體（工單 21：5 個分頁、沒有「更多」），所以本工單做完後，面板只在切到 `web` 變體時用得到。照本 SPEC 做即可，本工單不需要知道變體。

## 面板內容與順序（已決定，依觀察）
1. 標題 `More`
2. 區段標題 `Tabs`：Chat、Feed、Ideas、Goals、Library 五項（資料取自 `nav.ts` 的 `museTabItems`，排除 key 為 `menu` 的那項）
3. 區段標題 `Spaces`：每個空間一列（本工單先由 props 傳入，預設空陣列；18 號工單才接真資料）
4. `Create space`
5. 分隔線
6. `Report a problem`
7. `Settings`

真站上 Feed／Ideas／Goals／Library 與各空間列右側的 `⋯` 內容**未確認**，本工單不做那些 `⋯`。

## 做法要點（已決定，不要改方案）

### 新檔 `src/web/muse/menu/more-sheet.tsx`（與 `more-sheet.css`）
```ts
export function MuseMoreSheet(props: {
  open: boolean;
  spaces?: Array<{ id: string; name: string }>;
  onClose: () => void;
  onReport?: () => void;
})
```
- `open` 為 false 時回 `null`。
- 結構：`<div data-testid="muse-more-backdrop">`（點擊呼叫 `onClose`）與 `<div data-testid="muse-more-sheet" role="dialog" aria-modal="true" aria-label="More">`。在 sheet 上按 `Escape` 呼叫 `onClose`。
- 項目都是 `<button type="button">`，testid：
  - 頁籤：`muse-more-tab-<key>`（chat、feed、ideas、goals、library），點擊 `navigate(item.path)` 後 `onClose()`
  - 空間：`data-testid="muse-more-space" data-space="<id>"`，顯示 name，點擊 `navigate('/library')` 後 `onClose()`
  - `muse-more-create-space` → `navigate('/spaces/new')` 後 `onClose()`
  - `muse-more-report` → 有 `onReport` 時呼叫它後 `onClose()`；沒有時 `disabled`
  - `muse-more-settings` → `navigate('/settings')` 後 `onClose()`
- 樣式：固定在底部、全寬、圓角上緣、最大高度 80vh 可捲動，位於分頁列之上；只用 `tokens.css` 既有變數。

### 改 `src/web/muse/shell.tsx`
- 分頁列中 key 為 `menu` 的那顆按鈕（testid 維持 `muse-nav-item-menu`）改成：`aria-haspopup="dialog"`、`aria-expanded`，點擊切換面板開關，**不再** `navigate`。其餘按鈕行為不變。
- `MuseShell` 內用 `useState` 記錄開關；面板開啟條件＝state 為 true 或 `path === '/menu'`。`onClose`：把 state 設 false，且若 `path === '/menu'` 就 `navigate('/')`。
- 在 shell 最外層內渲染 `<MuseMoreSheet open={…} onClose={…} />`。

### 改 `src/web/muse/nav.ts`、`routes.ts`、`wiring.tsx`
- `nav.ts`：只把 `museTabItems` 中 `menu` 那項的 label 由 `Menu` 改成 `More`，其他不動。
- `routes.ts`：`MuseView` 加 `'menu'`；`museView('/menu')` 回 `'menu'`（放在 `'empty'` 判斷之前）；`museRoutes['/menu']` 改成 `'More'`。
- `wiring.tsx`：`view === 'menu'` 時不渲染任何 route 內容與空白佔位（面板由 shell 負責）。

## 不准做的事
- 不改 `src/web/app.tsx`、既有測試檔。既有三個 muse 測試必須照過（`muse-nav-item-menu` 這個 testid 必須留在分頁列內）。
- 不加依賴。不寫程式碼註解與 JSDoc。不 commit、不 push。
