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

## 審查退回（第 1 輪，必須逐點處理）
- 第 1、5 項不通過：直接進入 `/menu` 後選 Goals、Library 或 Settings，會先導向目標，再被 `onClose()` 導回 `/`。`closeMore` 仍持有 `/menu` 的 `path`，因此覆蓋選項導頁。見 `src/web/muse/menu/more-sheet.tsx:19-22`、`src/web/muse/shell.tsx:52-55`。
- 第 2 項不通過：工單要求「從底部升起」，樣式只有固定定位，沒有進場動畫或過渡；面板會直接出現。見 `task/SPEC.md:4`、`src/web/muse/menu/more-sheet.css:8-24`。
- 第 2、5 項不通過：面板宣告 `aria-modal`，卻沒有移入、限制或還原焦點。鍵盤開啟後焦點仍在 More 按鈕，Escape 事件不會傳入面板的處理器。見 `src/web/muse/shell.tsx:93`、`src/web/muse/menu/more-sheet.tsx:27-35`。
- 第 3 項通過：完整 diff 未修改或刪除既有測試與驗收。見 `task/review.diff:1-336`。
- 第 4 項通過：六個改動檔案均在允許範圍，未變更 `app.tsx`、相依或加入程式碼註解。見 `task/scope.txt:1-5`、`task/review.diff:1-336`。
- 第 5 項其餘檢查：diff 未見憑證、個資或資料刪除操作；上述導頁錯誤仍足以拒絕。見 `task/review.diff:1-336`。

REASON: `/menu` 選項導頁會被關閉回呼覆蓋，且缺少升起動態與模態焦點管理。
VERDICT: REJECT
完成後寫 task/fix-round-1.md，逐點說明處理方式；不得刪弱既有測試。

## 審查退回（第 1 輪，必須逐點處理）
1. 目標實作通過：項目取自導覽資料，沒有寫死驗收結果；導頁後依目前網址關閉，已修正 `/menu` 覆蓋目標導頁的問題。見 `src/web/muse/menu/more-sheet.tsx:5`、`src/web/muse/menu/more-sheet.tsx:36`、`src/web/muse/shell.tsx:54`。
2. 完整需求不通過：工單要求再次點 More 切換關閉，但面板與分頁列同為 `bottom: 0`，面板 `z-index: 40`、全畫面背景 `z-index: 39`，均高於分頁列的 `30`。實際操作時 More 被遮住，無法再次點擊；直接派送 click 的驗收無法證明此互動成立。見 `task/SPEC.md:41`、`src/web/muse/menu/more-sheet.css:1`、`src/web/muse/menu/more-sheet.css:8`、`src/web/muse/tokens.css:195`。
3. 測試保留通過：完整 diff 僅包含六個產品檔案，未修改既有測試或驗收。見 `task/review.diff:1`、`task/review.diff:42`、`task/review.diff:120`、`task/review.diff:252`。
4. 範圍通過：六個檔案均在允許範圍；未見相依變更、`app.tsx` 修改或新增程式碼註解；修正說明已提供。見 `task/scope.txt:1`、`task/review.diff:142`、`task/fix-round-1.md:3`。
5. 風險檢查：diff 未見憑證、個資或資料刪除操作；上述遮擋已構成明確互動錯誤。見 `src/web/muse/menu/more-sheet.tsx:36`、`src/web/muse/menu/more-sheet.css:13`、`src/web/muse/shell.tsx:97`。

REASON: 面板與背景遮住 More 按鈕，未滿足再次點擊切換關閉的要求。
VERDICT: REJECT
完成後寫 task/fix-round-1.md，逐點說明處理方式；不得刪弱既有測試。

## 審查退回（第 2 輪，必須逐點處理）
1. 目標實作通過：項目取自導覽資料，沒有寫死驗收結果；導頁後依目前網址關閉，已修正 `/menu` 覆蓋目標導頁的問題。見 `src/web/muse/menu/more-sheet.tsx:5`、`src/web/muse/menu/more-sheet.tsx:36`、`src/web/muse/shell.tsx:54`。
2. 完整需求不通過：工單要求再次點 More 切換關閉，但面板與分頁列同為 `bottom: 0`，面板 `z-index: 40`、全畫面背景 `z-index: 39`，均高於分頁列的 `30`。實際操作時 More 被遮住，無法再次點擊；直接派送 click 的驗收無法證明此互動成立。見 `task/SPEC.md:41`、`src/web/muse/menu/more-sheet.css:1`、`src/web/muse/menu/more-sheet.css:8`、`src/web/muse/tokens.css:195`。
3. 測試保留通過：完整 diff 僅包含六個產品檔案，未修改既有測試或驗收。見 `task/review.diff:1`、`task/review.diff:42`、`task/review.diff:120`、`task/review.diff:252`。
4. 範圍通過：六個檔案均在允許範圍；未見相依變更、`app.tsx` 修改或新增程式碼註解；修正說明已提供。見 `task/scope.txt:1`、`task/review.diff:142`、`task/fix-round-1.md:3`。
5. 風險檢查：diff 未見憑證、個資或資料刪除操作；上述遮擋已構成明確互動錯誤。見 `src/web/muse/menu/more-sheet.tsx:36`、`src/web/muse/menu/more-sheet.css:13`、`src/web/muse/shell.tsx:97`。

REASON: 面板與背景遮住 More 按鈕，未滿足再次點擊切換關閉的要求。
VERDICT: REJECT
完成後寫 task/fix-round-2.md，逐點說明處理方式；不得刪弱既有測試。

## 審查退回（第 3 輪，必須逐點處理）
1. 目標實作通過：頁籤取自既有資料，選項確實導頁並關閉面板，未見寫死驗收結果或特判測試輸入。見 `src/web/muse/menu/more-sheet.tsx:5`、`:36`。

2. 完整需求不通過：手機版把背景降到分頁列下方，使整列按鈕都能操作。開啟面板後點 Goals，會導頁但保持面板開啟，焦點落在面板外；此時 Escape 無法觸發只掛在面板上的處理器，Tab 限制也失效。前輪要求的模態焦點管理仍未完整成立。見 `src/web/muse/menu/more-sheet.css:37`、`src/web/muse/shell.tsx:97`、`src/web/muse/menu/more-sheet.tsx:51`、`task/SPEC.md:57`。

3. 測試保留通過：完整差異只有六個產品檔案，未修改或刪除既有測試與驗收。見 `task/review.diff:1`、`:42`、`:120`、`:142`、`:262`。

4. 範圍通過：改動符合允許路徑，未見相依變更、`app.tsx` 修改或新增程式碼註解；兩輪修正說明均存在。見 `task/scope.txt:1`、`task/review.diff:1`、`task/fix-round-1.md:3`、`task/fix-round-2.md:3`。

5. 風險檢查不通過：上述操作會讓宣告 `aria-modal="true"` 的面板失去鍵盤關閉與焦點限制，屬明確互動錯誤。完整差異未見憑證、個資或資料刪除操作。見 `src/web/muse/menu/more-sheet.tsx:48`、`:51`、`src/web/muse/shell.tsx:97`。

REASON: 分頁列可把焦點移出仍開啟的模態面板，導致 Escape 與焦點限制失效。
VERDICT: REJECT
完成後寫 task/fix-round-3.md，逐點說明處理方式；不得刪弱既有測試。

## 審查退回（第 4 輪，必須逐點處理）
1. 目標實作通過：頁籤取自既有導覽資料，選項會導頁並關閉面板，未見寫死驗收值或特判測試輸入。見 `src/web/muse/menu/more-sheet.tsx:5`、`:61`。

2. 完整需求不通過：工單明定其餘分頁按鈕行為不變，但面板開啟時，實作停用 Chat、Feed、Ideas、Goals、Library，使原本的導頁操作失效。這以取消操作處理前輪焦點問題，未滿足全部需求。見 `task/SPEC.md:41`、`src/web/muse/shell.tsx:100`、`task/fix-round-3.md:3`。

3. 測試保留通過：完整 diff 僅含六個產品檔案，未修改或刪除既有測試與驗收。見 `task/review.diff:1`、`:12`、`:42`、`:124`、`:146`、`:276`。

4. 檔案範圍通過：改動路徑符合允許範圍，未見 `app.tsx`、相依變更或新增程式碼註解；第三輪修正說明存在。見 `task/scope.txt:1`、`task/review.diff:1`、`task/fix-round-3.md:3`。

5. 風險檢查：完整 diff 未見憑證、個資或資料刪除操作；仍有上述明確操作退化。見 `task/review.diff:1`、`src/web/muse/shell.tsx:100`。

REASON: 面板開啟時停用其餘五個分頁，違反工單要求其餘按鈕行為不變。
VERDICT: REJECT
完成後寫 task/fix-round-4.md，逐點說明處理方式；不得刪弱既有測試。

## 裁決補充（主 session，優先於前述審查退回）
More 面板不得停用或覆蓋其他五個分頁。做法：面板（含背景遮罩）的 z-index 必須低於分頁列，且面板底緣停在分頁列上緣（bottom 設為分頁列高度），這樣 More 按鈕與其餘分頁都保持可點，再點 More 即切換關閉；不要用 disabled／pointer-events 去停用任何分頁。

## 審查退回（第 5 輪，必須逐點處理）
1. 目標實作通過：頁籤取自既有資料，選項會導頁並關閉面板，未見寫死驗收結果或特判測試輸入。見 `src/web/muse/menu/more-sheet.tsx:5`、`src/web/muse/menu/more-sheet.tsx:68`。

2. 完整需求不通過：最新裁決要求面板與背景的 z-index 都低於分頁列。背景已降為 `29`，但面板仍為 `40`，高於分頁列的 `30`；手機樣式只調整 bottom，沒有修正面板層級。進場動畫從 `translateY(100%)` 開始，也會經過並遮住分頁列。見 `task/SPEC.md` 最末裁決、`src/web/muse/menu/more-sheet.css:13`、`src/web/muse/menu/more-sheet.css:29`、`src/web/muse/menu/more-sheet.css:37`、`src/web/muse/tokens.css:200`。

3. 測試保留通過：完整 diff 僅含六個產品檔案，未修改或刪除既有測試與驗收。見 `task/review.diff:1`、`task/review.diff:12`、`task/review.diff:42`。

4. 範圍通過：改動符合允許路徑，未見 `app.tsx`、相依變更或新增程式碼註解；第四輪修正說明存在。見 `task/scope.txt:1`、`task/review.diff:1`、`task/fix-round-4.md:3`。

5. 風險檢查不通過：面板開啟時，所有面板外焦點都被強制移回第一個選項，鍵盤無法聚焦 More 或其餘分頁，仍未保留其餘分頁的完整操作能力。未見憑證、個資或資料刪除操作。見 `src/web/muse/menu/more-sheet.tsx:43`、`src/web/muse/menu/more-sheet.tsx:51`、`src/web/muse/shell.tsx:98`。

REASON: 面板層級違反最新裁決，且焦點限制使鍵盤無法操作分頁列。
VERDICT: REJECT
完成後寫 task/fix-round-5.md，逐點說明處理方式；不得刪弱既有測試。

## 審查退回（第 6 輪，必須逐點處理）
1. 目標實作通過：頁籤取自既有資料，選項會導頁並關閉面板，未見寫死驗收結果或特判測試輸入。見 `src/web/muse/menu/more-sheet.tsx:5`、`src/web/muse/menu/more-sheet.tsx:68`。

2. 完整需求不通過：最新裁決要求面板與背景的 z-index 都低於分頁列。背景已降為 `29`，但面板仍為 `40`，高於分頁列的 `30`；手機樣式只調整 bottom，沒有修正面板層級。進場動畫從 `translateY(100%)` 開始，也會經過並遮住分頁列。見 `task/SPEC.md` 最末裁決、`src/web/muse/menu/more-sheet.css:13`、`src/web/muse/menu/more-sheet.css:29`、`src/web/muse/menu/more-sheet.css:37`、`src/web/muse/tokens.css:200`。

3. 測試保留通過：完整 diff 僅含六個產品檔案，未修改或刪除既有測試與驗收。見 `task/review.diff:1`、`task/review.diff:12`、`task/review.diff:42`。

4. 範圍通過：改動符合允許路徑，未見 `app.tsx`、相依變更或新增程式碼註解；第四輪修正說明存在。見 `task/scope.txt:1`、`task/review.diff:1`、`task/fix-round-4.md:3`。

5. 風險檢查不通過：面板開啟時，所有面板外焦點都被強制移回第一個選項，鍵盤無法聚焦 More 或其餘分頁，仍未保留其餘分頁的完整操作能力。未見憑證、個資或資料刪除操作。見 `src/web/muse/menu/more-sheet.tsx:43`、`src/web/muse/menu/more-sheet.tsx:51`、`src/web/muse/shell.tsx:98`。

REASON: 面板層級違反最新裁決，且焦點限制使鍵盤無法操作分頁列。
VERDICT: REJECT
必須實際修改 scope 內檔案以處理意見（驗收會比對內容雜湊）；不得刪弱既有測試；不要建立 task/ 底下的新檔。
