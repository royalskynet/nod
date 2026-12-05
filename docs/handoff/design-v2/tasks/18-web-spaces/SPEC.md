# 18 web-spaces：Spaces、Create space 頁與「更多」面板接真的空間清單

## 目標
Spaces 頁列出空間；Create space 頁可建立空間；手機「更多」面板的 Spaces 區段顯示真的空間。以手機寬度（390px）為設計與驗收基準。

## 前置
工單 08（後端）、12（`src/web/muse/data.ts`）、21（app 變體的頂部列與抽屜）與 01（`shell.tsx` 已有「更多」面板、`routes.ts` 已有 `'menu'`）已完成。

## 做法要點（已決定，不要改方案）
寫入與查詢都經 `load`（預設 `museLoad`）；失敗顯示在該頁 error 元素，不可丟出未處理的例外。所有來自 API 的文字以純文字渲染。

### 新檔 `src/web/muse/spaces/spaces-page.tsx`
`export function MuseSpacesPage({ create, load }: { create: boolean; load?: MuseLoad })`
- `create` 為 false：最外層 `<section data-testid="muse-spaces">`；載入 `/api/muse/spaces`；每個空間一列 `<button data-testid="muse-space-row" data-space="<id>">`（顯示 name 與檔案數），點擊 `navigate('/library')`；另有一顆 `<button data-testid="muse-space-new">Create space</button>`，點擊 `navigate('/spaces/new')`。狀態：`muse-spaces-loading`、`muse-spaces-unavailable`、`muse-spaces-error`。
- `create` 為 true：最外層 `<section data-testid="muse-space-create">`；`<form data-testid="muse-space-form">` 內 `<input data-testid="muse-space-input" aria-label="Space name" maxLength={64}>` 與送出鈕 `muse-space-submit`。送出時 name trim 後為空不送；否則 `POST /api/muse/spaces`，body `{ name }`；成功後 `navigate('/spaces')`；失敗顯示 `muse-space-error`（含伺服器錯誤訊息）並留在原頁。

### 改 `src/web/muse/shell.tsx`（「更多」面板接真的空間清單）
「更多」面板只存在於 `web` 變體（工單 21 之後預設是 `app` 變體，沒有這個面板；app 變體從漢堡抽屜的 Spaces 進到本工單的 Spaces 頁）。下面的改動只影響 `web` 變體，不要動 21 加的頂部列與抽屜；變體不是 `web` 時不要發空間清單的請求。
- `MuseShell` 加選填 prop `load?: MuseLoad`。
- 面板開啟時才載入：`useMuseData(面板開啟 ? '/api/muse/spaces' : null, load)`；把回應的 `spaces` 去掉 id 為 `_root` 與 `muse` 的項目後，以 `{ id, name }` 傳給 `MuseMoreSheet` 的 `spaces`。載入失敗或 `available: false` 時傳空陣列，面板其餘項目照常可用。

### 改 `src/web/muse/routes.ts` 與 `src/web/muse/wiring.tsx`
- `MuseView` 加 `'spaces' | 'space-new'`；`museView('/spaces')`、`('/spaces/new')` 分別回這兩個值（放在 `'empty'` 判斷之前）。
- wiring：`spaces` → `<MuseSpacesPage create={false} />`；`space-new` → `<MuseSpacesPage create />`。

樣式新增 `src/web/muse/spaces/spaces.css`，只用 `tokens.css` 既有變數；單欄、390px 寬可用。

## 不准做的事
- 版面以手機寬度 390–430px 為準（工單 20 之後，桌面也是 430px 單欄）。CSS 若需要寬度斷點，寫 `@container muse (max-width: …)`，不可寫 `@media` 的寬度查詢；不要為寬螢幕另外設計多欄版面。
- 不改 `src/web/app.tsx`、`src/web/lib/*`、`src/web/muse/data.ts`、`nav.ts`、既有測試檔。既有三個 muse 測試必須照過。
- 不加依賴。不寫程式碼註解與 JSDoc。不 commit、不 push。
