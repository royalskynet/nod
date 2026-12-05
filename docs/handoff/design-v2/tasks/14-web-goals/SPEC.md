# 14 web-goals：Goals 頁接真資料

## 目標
Goals 頁可新增、勾選完成、刪除目標，資料來自 `/api/muse/goals`。以手機寬度（390px）為設計與驗收基準。

## 前置
工單 09（後端）與 12（`src/web/muse/data.ts` 的 `MuseLoad`、`museLoad`、`useMuseData`）已完成。

## 做法要點（已決定，不要改方案）
所有寫入都用 `load(path, { method, body: JSON.stringify(...) })`，成功後呼叫 `refresh()` 重新載入清單；寫入失敗把錯誤訊息顯示在該頁的 error 元素，不可丟出未處理的例外。文字一律純文字渲染。寫入失敗時，error 元素與原本的清單、表單同時顯示（清單不可消失）；只有「讀取」失敗時才只顯示 error。

### 新檔 `src/web/muse/goals/goals-page.tsx`
`export function MuseGoalsPage({ load }: { load?: MuseLoad })`
- 最外層 `<section data-testid="muse-empty-goals">`（沿用既有契約的 testid，既有測試依賴它）。
- 表單 `<form data-testid="muse-goal-form">`：`<input data-testid="muse-goal-input" aria-label="New goal" maxLength={200}>` 與 `<button type="submit" data-testid="muse-goal-add">Add goal</button>`。送出時 title trim 後為空就不送；否則 `POST /api/muse/goals`，body `{ title }`，成功後清空輸入框。
- 依真站觀察，目標分成狀態區段：未完成的放在 `<section data-testid="muse-goals-section" data-section="tracking">`（標題 `Tracking`），已完成的放在 `data-section="done"`（標題 `Done`）；某區段沒有目標就不渲染該區段。真站每列右側與標題右上的 `⋯` 內容未確認，本工單不做。
- 每個目標一列 `data-testid="muse-goal-row"`：
  - `<input type="checkbox" data-testid="muse-goal-done" checked={done}>`，切換時 `PATCH /api/muse/goals/<encodeURIComponent(id)>`，body `{ done: !done }`
  - title、detail 文字
  - `<button data-testid="muse-goal-delete" aria-label="Delete goal">`，點擊 `DELETE /api/muse/goals/<encodeURIComponent(id)>`
- 狀態：載入中 `muse-goals-loading`；`available: false` → `muse-goals-unavailable`（此時不顯示表單）；`invalid: true` → `muse-goals-invalid`（文字含 `muse/goals.json`，此時不顯示表單）；錯誤 → `muse-goals-error`；沒有目標 → `muse-goals-none`。

### 版面（依使用者手機 App 截圖，2026-12-05）
- 頁面最上方一個左對齊的大標題 `<h1 data-testid="muse-page-title">Goals</h1>`（頂部列與底部分頁列由工單 21 負責，本工單不做）。標題在載入中、錯誤、空狀態等所有狀態都要顯示。
- 每個區段標題前有一個彩色圓點 `<span data-testid="muse-goals-dot" aria-hidden="true">`（`tracking` 綠、`done` 藍，顏色寫在 CSS）。
- 每列：左邊勾選框、右邊標題（白）與說明（灰），最右是刪除鈕。截圖最右是三點選單，內容未確認，本期放刪除鈕。
- 區段內超過 4 列時只顯示前 4 列，後面接 `<button type="button" data-testid="muse-goals-more">Show N more</button>`（N 是被收起的列數），點了展開該區段全部並隱藏這顆鈕。
- 表單放在清單下方（截圖底部是「設定目標」）。
- 截圖的兩組是「追蹤」與「目標」；兩者在資料上的差別未確認，本期仍以「未完成／已完成」分組。

### 改 `src/web/muse/wiring.tsx`
`view === 'goals'`：呼叫端傳入的 `goalRows` 為空陣列（預設）時渲染 `<MuseGoalsPage />`；非空時維持原本的 `MuseGoalsEmpty`。

樣式加在既有 `goals-empty.css`，只用 `tokens.css` 既有變數；單欄、390px 寬可用。

## 不准做的事
- 版面以手機寬度 390–430px 為準（工單 20 之後，桌面也是 430px 單欄）。CSS 若需要寬度斷點，寫 `@container muse (max-width: …)`，不可寫 `@media` 的寬度查詢；不要為寬螢幕另外設計多欄版面。
- 不改 `src/web/app.tsx`、`src/web/lib/*`、`src/web/muse/data.ts`、既有測試檔。既有三個 muse 測試必須照過。
- 不加依賴。不寫程式碼註解與 JSDoc。不 commit、不 push。
