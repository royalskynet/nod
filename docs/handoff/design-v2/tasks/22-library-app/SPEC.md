# 22 library-app：Library 的 app 變體（兩段切換＋單欄清單）

## 目標
變體設定為 `app`（預設）時，Library 頁照使用者手機 App 的樣子呈現：頂部「Files／Media」兩段切換，下面是單欄清單，空間與檔案排在同一份清單裡，每列右邊有三點選單。變體為 `web` 時維持工單 13 的「類別下拉＋卡片」。

## 前置
工單 13 已完成（`src/web/muse/library/library-page.tsx` 的 `MuseLibraryPage` 已收 `variant` prop、最外層有 `data-testid="muse-library-page"`，目前兩個值都渲染 web 版）。後端 API 不變。

## 資料（後端回應形狀，工單 07、08 已定）
- `GET /api/muse/spaces` → `{ available: boolean, spaces: Array<{ id, name, files, updatedAt }> }`
- `GET /api/muse/library?kind=files|media[&space=<id>]` → `{ available: boolean, files: Array<{ space, path, name, ext, size, kind, updatedAt }>, truncated: boolean }`

## 做法要點（已決定，不要改方案）
只改 `library-page.tsx`（與 `library.css`）。在檔內新增 app 版的元件，由 `MuseLibraryPage` 依 variant 選用：`variant`（沒給時用 `museVariant()`）是 `app` 時渲染 app 版，最外層 `data-variant="app"`；是 `web` 時行為與工單 13 完全相同。

### app 版結構
- 兩段切換：`<div role="tablist" data-testid="muse-library-segments">`，內含兩顆 `<button type="button" role="tab" data-testid="muse-library-segment" data-segment="files|media" aria-selected>`，文字 `Files`、`Media`。預設 `files`。
- app 版**沒有**類別下拉（不渲染 `muse-library-category`）與建立鈕。
- 清單 `<ul data-testid="muse-library-list">`，每列 `<li data-testid="muse-library-row" data-kind="space|file">`：左圖示、標題、灰色副標、最右 `<button type="button" data-testid="muse-library-row-more" aria-label="More options">`。
- **Files 段**：同時載入 `/api/muse/spaces` 與 `/api/muse/library?kind=files`。
  - 先列空間（排除 id 為 `_root` 與 `muse` 的），再列檔案（排除 `space === 'muse'` 的）；兩者各自維持 API 回傳的順序。
  - 空間列：`data-space="<id>"`，標題是 name，副標 `Space`。點標題區（`<button type="button" data-testid="muse-library-row-open">`）進入該空間：改載 `/api/muse/library?space=<encodeURIComponent(id)>&kind=files`，清單只剩該空間的檔案，並在清單上方顯示 `<button type="button" data-testid="muse-library-space-filter">`（文字含空間 name），點它回到全部。
  - 檔案列：標題是 `name`，副標是 `ext` 大寫（`ext` 是空字串時用 `File`）。
- **Media 段**：載入 `/api/muse/library?kind=media`，只有檔案列。切換段落時清除空間篩選。
- 三點選單：點了在該列顯示 `data-testid="muse-library-row-menu"`；再點一次或點別列的三點會關閉（同時最多開一個）。
  - 檔案列的選單：`<a data-testid="muse-library-file-download" download href="/api/muse/library/file?space=<encodeURIComponent(space)>&path=<encodeURIComponent(path)>">Download</a>` 與 `<button type="button" data-testid="muse-library-file-copy">Copy path</button>`（`navigator.clipboard?.writeText` 存在才呼叫，失敗不可丟錯）。
  - 空間列的選單：`<button type="button" data-testid="muse-library-space-open">Open</button>`，行為同點標題。
- 狀態（testid 與工單 13 相同，同一時間只顯示一個）：載入中 `muse-library-loading`；任一回應 `available: false` → `muse-library-unavailable`；錯誤 → `muse-library-error`（顯示錯誤訊息）；清單沒有任何列 → `muse-library-empty`（在空間篩選中也一樣，此時 `muse-library-space-filter` 仍要顯示，使用者才回得去）。檔案回應 `truncated: true` 時另外顯示 `muse-library-truncated`。
- 檔名、路徑、空間名一律以純文字渲染。
- 樣式加在 `library.css`：單欄、列高寬鬆、390px 可用；寬度條件只能寫 `@container muse (…)`。

## 不准做的事
- 不改後端、`data.ts`、`layout.ts`、`wiring.tsx`、`shell.tsx`。不改 web 版的行為與 testid。
- 不把使用者截圖裡的任何檔名、空間名或圖片放進程式碼或測試。
- 不加依賴。不寫程式碼註解與 JSDoc。不 commit、不 push。
