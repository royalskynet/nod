# 13 web-library：Library 頁接真資料（類別下拉＋卡片）

## 目標
Library 頁顯示真實的空間與檔案。依真站 web 觀察（`observation-v2.md` 第 3 節）：頂部是**類別下拉**（不是固定雙分頁），內容是**單欄大卡片**，每張卡片有「更多」選單；右上有建立鈕 `＋`。

## 前置
工單 07、08 已完成（後端 API 存在），20 已完成（`src/web/muse/layout.ts` 的 `MuseVariant`、`museVariant`），12 已完成（`src/web/muse/data.ts` 的 `MuseLoad`、`museLoad`、`useMuseData`，本工單不可改它）；前端測試不需要後端在跑。

## 類別（已決定）
下拉的分組與順序照觀察；每個類別對應的資料如下（後端 API 不變，影音細分在前端依副檔名做）：

| 分組 | 類別 key | 顯示文字 | 資料 |
|---|---|---|---|
| Files | `spaces` | Spaces | `/api/muse/spaces` 的空間卡片（預設類別） |
| Files | `documents` | Documents | `/api/muse/library?kind=files`，前端排除 `space === 'muse'` 的檔 |
| Media | `images` | Images | `/api/muse/library?kind=media`，前端只留 ext 為 `png jpg jpeg gif webp svg` |
| Media | `videos` | Videos | 同上，只留 `mp4 mov webm mkv` |
| Media | `podcasts` | Podcasts | 同上，只留 `mp3 wav m4a ogg` |
| （無分組） | `system` | System files | 空間清單裡有 id 為 `muse` 的空間時載入 `/api/muse/library?space=muse&kind=files`；沒有就直接顯示空狀態、不發請求 |

「System files」在真站的實際內容未確認；上表是本專案自己的定義（Nod 自己管理的 `muse/goals.json`、`muse/ideas.json`）。真站類別選項 `⋯` 的內容未確認，本工單不做。

## 變體（已決定）
Library 的呈現有兩種變體，由工單 20 的設定決定（`nod.muse.variant`，預設 `app`）：
- `web`：本工單實作的「類別下拉＋單欄大卡片」。
- `app`：使用者實機 App 的樣子（頂部「檔案／影音內容」兩段切換＋單欄清單，空間與檔案同列）。**本工單不實作**，由工單 22 接著做（使用者已貼實機截圖，版面已確定）。

本工單只預留介面：`MuseLibraryPage` 多收一個選填 prop `variant?: MuseVariant`，沒給時用 `museVariant()`。最外層元素加 `data-testid="muse-library-page"` 與 `data-variant`。目前不論傳入什麼，都渲染 web 版，`data-variant` 一律是 `web`（等 app 版做出來才會出現 `app`）。把 web 版的畫面寫成檔內一個獨立元件（例如 `LibraryWeb`），由 `MuseLibraryPage` 依 variant 選用，之後加 app 版時不必重寫。

## 做法要點（已決定，不要改方案）

### 新檔 `src/web/muse/library/library-page.tsx`
`export function MuseLibraryPage({ load }: { load?: MuseLoad })`，內部用既有的 `MuseLibraryLayout`（不改它的 testid）：

- **controls**（頂部列）：
  - 下拉觸發鈕 `<button data-testid="muse-library-category" aria-haspopup="listbox" aria-expanded>`，文字是目前類別的顯示文字。
  - 點開後顯示 `<div data-testid="muse-library-category-menu" role="listbox">`，內含分組標題 `Files`、`Media` 與六個 `<button role="option" data-testid="muse-library-category-option" data-category="<key>" aria-selected>`，順序 `spaces documents images videos podcasts system`。選了就關閉選單並切換類別。
  - 建立鈕 `<button data-testid="muse-library-create" aria-label="Create">`，點擊 `navigate('/spaces/new')`。
- **categories**（桌面第二欄 `muse-library-nav`）：同樣六個類別的直式清單，`<button data-testid="muse-library-nav-option" data-category="<key>" aria-current>`，行為同下拉選項。
- **content**：
  - `spaces` 類別：每個空間一張 `<button data-testid="muse-library-space-card" data-space="<id>">`（顯示 name、檔案數、`updatedAt` 的本地化日期或空字串）。點了切到 `documents` 類別並只看該空間：網址改為 `/api/muse/library?space=<encodeURIComponent(id)>&kind=files`，並顯示 `<button data-testid="muse-library-space-filter">`（文字含空間 name；點擊取消篩選，回到全部文件）。切換到其他類別時清除空間篩選。
  - 檔案卡片的順序＝API 回傳順序（前端只篩選、不重排）。
  - 其餘類別：每個檔案一張 `<article data-testid="muse-library-file">`，內含預覽區（v1 用類型圖示佔位，不載入檔案內容）、`name`、第二行 `<空間 name>/<path>`、類型（ext 大寫）與更新日期。
  - 每張檔案卡一顆 `<button data-testid="muse-library-file-more" aria-label="More options">`；點了在該卡顯示 `data-testid="muse-library-file-menu"`，內含：
    - `<a data-testid="muse-library-file-download" download href="/api/muse/library/file?space=<encodeURIComponent(space)>&path=<encodeURIComponent(path)>">Download</a>`
    - `<button data-testid="muse-library-file-copy">Copy path</button>`（`navigator.clipboard?.writeText` 存在才呼叫，失敗不可丟錯）
    - 再點一次或點別張卡的「更多」會關閉。
  - 狀態（同一時間只顯示一個）：載入中 `muse-library-loading`；`available: false` → `muse-library-unavailable`；錯誤 → `muse-library-error`（顯示錯誤訊息）；該類別沒有項目 → `muse-library-empty`。
  - 回應 `truncated: true` 時另外顯示 `muse-library-truncated`。
- 檔名與路徑一律以純文字渲染（不可用 `dangerouslySetInnerHTML`）。
- 樣式加在既有 `src/web/muse/library/library.css`，只用 `tokens.css` 既有變數；卡片單欄、390px 寬可用。桌面版 Library 的真站版面未確認，桌面先沿用同一套單欄卡片。

### 改 `src/web/muse/wiring.tsx`
`view === 'library'` 且呼叫端沒有傳 `libraryContent`／`libraryCategories`／`libraryControls` 任何一個時，渲染 `<MuseLibraryPage />`；有傳就維持原本行為。

## 不准做的事
- 版面以手機寬度 390–430px 為準（工單 20 之後，桌面也是 430px 單欄）。CSS 若需要寬度斷點，寫 `@container muse (max-width: …)`，不可寫 `@media` 的寬度查詢；不要為寬螢幕另外設計多欄版面。
- 不改 `src/web/app.tsx`、`src/web/lib/*`、後端、既有測試檔。既有三個 muse 測試必須照過。
- 不做刪除、改名、上傳、圖片預覽。
- 不加依賴。不寫程式碼註解與 JSDoc。不 commit、不 push。
