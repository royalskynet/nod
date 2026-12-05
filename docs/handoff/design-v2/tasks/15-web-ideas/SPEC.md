# 15 web-ideas：Ideas 頁接真資料

## 目標
Ideas 頁可新增、刪除點子並依分組顯示，資料來自 `/api/muse/ideas`。以手機寬度（390px）為設計與驗收基準。

## 前置
工單 10（後端）與 12（`src/web/muse/data.ts`）已完成。

## 做法要點（已決定，不要改方案）
所有寫入都用 `load(path, { method, body: JSON.stringify(...) })`，成功後呼叫 `refresh()` 重新載入清單；寫入失敗把錯誤訊息顯示在該頁的 error 元素，不可丟出未處理的例外。文字一律純文字渲染。寫入失敗時，error 元素與原本的清單、表單同時顯示（清單不可消失）；只有「讀取」失敗時才只顯示 error。

### 新檔 `src/web/muse/feed/ideas-page.tsx`
`export function MuseIdeasPage({ load }: { load?: MuseLoad })`
- 用既有的 `MuseIdeas` 當外框（保留 `muse-ideas-list`），內容當 children 傳入。
- 表單 `muse-idea-form`、輸入 `muse-idea-input`（`aria-label="New idea"`）、送出鈕 `muse-idea-add`（文字 `Add idea`）：`POST /api/muse/ideas`，body `{ title }`。
- 每個點子一張單欄卡片 `muse-idea-row`（左側小圖示、title、detail）加刪除鈕 `muse-idea-delete`（`DELETE /api/muse/ideas/<id>`）。
- 依真站觀察，點子可分組：`group` 為空字串的點子排最前面、不顯示分組標題；其餘依 `group` 首次出現的順序分組，每組前面一個 `<h2 data-testid="muse-idea-group">`（文字是 group）。
- 狀態 testid：`muse-ideas-loading`、`muse-ideas-unavailable`、`muse-ideas-invalid`（文字含 `muse/ideas.json`）、`muse-ideas-error`、`muse-ideas-none`。

- `group` 欄位不存在時當成空字串。

### 版面（依使用者手機 App 截圖，2026-12-05）
- 頁面最上方一個左對齊的大標題 `<h1 data-testid="muse-page-title">Ideas</h1>`（頂部列與底部分頁列由工單 21 負責，本工單不做）。標題在載入中、錯誤、空狀態等所有狀態都要顯示。
- 每列：左圖示、標題（白）、說明（灰），列與列之間一條細線；分組標題是左對齊的小標。刪除鈕放最右、低調顯示（截圖沒有這顆，但本期沒有別的刪除入口）。

### 改 `src/web/muse/wiring.tsx`
`view === 'ideas'`：渲染 `<MuseIdeasPage />`。

樣式加在既有 `muse-ideas.css`，只用 `tokens.css` 既有變數；單欄、390px 寬可用。

## 不准做的事
- 版面以手機寬度 390–430px 為準（工單 20 之後，桌面也是 430px 單欄）。CSS 若需要寬度斷點，寫 `@container muse (max-width: …)`，不可寫 `@media` 的寬度查詢；不要為寬螢幕另外設計多欄版面。
- 不改 `src/web/app.tsx`、`src/web/lib/*`、`src/web/muse/data.ts`、既有測試檔。既有三個 muse 測試必須照過。
- 不加依賴。不寫程式碼註解與 JSDoc。不 commit、不 push。
