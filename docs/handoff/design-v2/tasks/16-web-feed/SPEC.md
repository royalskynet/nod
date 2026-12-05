# 16 web-feed：Feed 頁接真資料

## 目標
Feed 顯示 `/api/muse/feed` 的卡片與各來源狀態。以手機寬度（390px）為設計與驗收基準。

## 前置
工單 11（後端）與 12（`src/web/muse/data.ts`）已完成。

## 做法要點（已決定，不要改方案）
寫入與查詢都經 `load`（預設 `museLoad`）；失敗顯示在該頁 error 元素，不可丟出未處理的例外。所有來自 API 的文字以純文字渲染。

### 新檔 `src/web/muse/feed/feed-page.tsx`
`export function MuseFeedPage({ load }: { load?: MuseLoad })`
- 載入 `/api/muse/feed`，把 `cards` 交給既有的 `MuseFeed`（**永遠渲染** `MuseFeed`，尚未載入或失敗時傳空陣列，保留 `muse-feed-stream`）。傳入前把每張卡的 `time` 轉成 `new Date(time).toLocaleString()`。
- `MuseFeed` 之外另有狀態元素：載入中 `muse-feed-loading`；錯誤 `muse-feed-error`；`sources` 中每個值為 `unavailable` 的來源各顯示一個 `<p data-testid="muse-feed-source-unavailable" data-source="<tasks|files|memory>">`。

### Feed 與真站的差異（本工單不做，未接後端）
真站 Feed 卡片有來源圖示、`⋯`、喜歡、「討論／現在就開始」互動列與右上「編輯動態消息指令」鈕。本期只做標題、時間、摘要（沿用既有 `MuseFeed` 卡片，不改它的結構）。其餘互動沒有後端，不新增假按鈕。

### 版面（依使用者手機 App 截圖，2026-12-05）
- 頁面最上方一個左對齊的大標題 `<h1 data-testid="muse-page-title">Feed</h1>`（頂部列與底部分頁列由工單 21 負責，本工單不做）。標題在載入中、錯誤、空狀態等所有狀態都要顯示。
- 截圖頂部的輸入框（建立某主題的動態消息）與卡片底部的愛心／討論／資訊鈕都沒有後端，本期不做，不放假按鈕。

### 改 `src/web/muse/wiring.tsx`
`view === 'feed'` 且呼叫端傳入的 `feedCards` 為空（預設）→ `<MuseFeedPage />`；非空維持原本的 `MuseFeed`。

樣式可加在既有 `muse-feed.css`，只用 `tokens.css` 既有變數；單欄、390px 寬可用。

## 不准做的事
- 版面以手機寬度 390–430px 為準（工單 20 之後，桌面也是 430px 單欄）。CSS 若需要寬度斷點，寫 `@container muse (max-width: …)`，不可寫 `@media` 的寬度查詢；不要為寬螢幕另外設計多欄版面。
- 不改 `src/web/app.tsx`、`src/web/lib/*`、`src/web/muse/data.ts`、`nav.ts`、既有測試檔。既有三個 muse 測試必須照過。
- 不加依賴。不寫程式碼註解與 JSDoc。不 commit、不 push。
