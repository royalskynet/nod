# 17 web-search：Search 頁接真資料

## 目標
Search 頁可輸入關鍵字查 `/api/muse/search`，分組顯示檔案、目標、點子與（選用的）記憶。以手機寬度（390px）為設計與驗收基準。

## 前置
工單 11（後端）與 12（`src/web/muse/data.ts`）已完成；01 已完成（`routes.ts` 已有 `'menu'`）。

## 做法要點（已決定，不要改方案）
寫入與查詢都經 `load`（預設 `museLoad`）；失敗顯示在該頁 error 元素，不可丟出未處理的例外。所有來自 API 的文字以純文字渲染。

### 新檔 `src/web/muse/search/search-page.tsx`
`export function MuseSearchPage({ load }: { load?: MuseLoad })`
- 最外層 `<section data-testid="muse-search" aria-label="Search">`。
- `<form data-testid="muse-search-form">` 內 `<input type="search" data-testid="muse-search-input" aria-label="Search" maxLength={200}>` 與送出鈕。送出時 q trim 後為空不查；否則載入 `/api/muse/search?q=<encodeURIComponent(q)>`。
- 結果分四組，每筆一個元素：檔案 `muse-search-file`（顯示 `name` 與 `<space>/<path>`）、目標 `muse-search-goal`、點子 `muse-search-idea`、記憶 `muse-search-memory`（顯示 `title` 與 `text`）。
- 狀態：尚未查詢時不顯示任何結果或狀態元素；查詢中 `muse-search-loading`；錯誤 `muse-search-error`；四組都空 `muse-search-none`；`sources.memory === 'unavailable'` 時顯示 `muse-search-memory-unavailable`。

### 改 `src/web/muse/routes.ts` 與 `src/web/muse/wiring.tsx`
- `MuseView` 加 `'search'`；`museView('/search')` 回 `'search'`（放在 `'empty'` 判斷之前）。
- wiring：`search` → `<MuseSearchPage />`。

樣式新增 `src/web/muse/search/search.css`，只用 `tokens.css` 既有變數；單欄、390px 寬可用。

## 不准做的事
- 版面以手機寬度 390–430px 為準（工單 20 之後，桌面也是 430px 單欄）。CSS 若需要寬度斷點，寫 `@container muse (max-width: …)`，不可寫 `@media` 的寬度查詢；不要為寬螢幕另外設計多欄版面。
- 不改 `src/web/app.tsx`、`src/web/lib/*`、`src/web/muse/data.ts`、`nav.ts`、既有測試檔。既有三個 muse 測試必須照過。
- 不加依賴。不寫程式碼註解與 JSDoc。不 commit、不 push。
