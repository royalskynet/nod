# 19 docs：把新設定與新行為寫進 docs/

## 目標
AGENTS.md 規定「設定、行為或安全規則改變時，同一批改動要更新 `docs/` 對應頁」。本工單補齊 01–18 與 20–22 的文件。

## 前置
01–13 已完成（文件描述的行為都已存在）。

## 做法要點（已決定，不要改方案）
先讀 `docs/src/content/docs/contribute/write-docs.mdx` 的寫法規則再動筆。只改下列三頁，英文撰寫，沿用該頁既有格式。

### `docs/src/content/docs/deploy/configuration.md`
在既有環境變數表加五列（放在 `NOD_DATA_ROOT` 那張表的適當位置）：
- `NOD_LADDER_SEARCH`：主機上 ladder-search 進入點的絕對路徑（建議 `…/scripts/ladder-bot`）。設定後 `web_search` 與 `fetch_content` 先用它，失敗時退回內建網頁工具。沒設就只用內建。
- `NOD_CLAUDE_MEM_URL`：claude-mem worker 的 loopback 位址，例如 `http://127.0.0.1:37702`。只接受 `127.0.0.1`、`localhost`、`[::1]`。
- `NOD_CLAUDE_MEM_TOKEN`：選填；worker 有開本機 API token 時使用。
- `NOD_CLAUDE_MEM_AGENT`：設 `1` 才讓 Pi 取得唯讀工具 `host_memory_search`。預設關。
- `NOD_CLAUDE_MEM_UI`：設 `1` 才讓 Muse 的 Feed 與 Search 顯示 claude-mem 內容。預設關。
並加一小段說明隱私影響：打開 `NOD_CLAUDE_MEM_AGENT` 後，搜尋到的私人筆記會成為模型上下文的一部分，會送到所設定的模型供應商。

### `docs/src/content/docs/deploy/muse-skin.md`
- 改寫 `## Limits`：刪掉「title-only empty states」那句；改成說明各頁資料來源：
  - Library：擁有者工作區的資料夾（Spaces）與檔案，類別下拉；只能下載，不能刪改。
  - Goals／Ideas：存在工作區 `muse/goals.json`、`muse/ideas.json`，Pi 也能用檔案工具讀寫；格式壞掉時介面只讀不寫。
  - Feed：最近任務、最近變動的檔案，加上選用的 claude-mem 近期筆記。
  - Search：檔名、Goals、Ideas，加上選用的 claude-mem 搜尋。
  - 手機底部「More」是面板；列出仍未實作的項目（Feed 的喜歡／討論、各列 `⋯`、Library 預覽圖）。
- 新增一節 `## Layout`：Muse 預設在所有視窗寬度都用手機版面（置中單欄，最寬 430px，底部分頁列）；`localStorage` 的 `nod.muse.layout` 設為 `desktop`（或開啟網址加 `?layout=desktop`、或用 More 面板的 `Desktop layout`）可切回原本的桌面版面；`nod.muse.variant` 預設 `app`（頂部列、五個分頁的膠囊列、漢堡抽屜、Library 兩段切換），設為 `web` 是六個分頁加 More 面板與 Library 類別下拉。
- 新增一節 `## API` 列出 `/api/muse/*` 路由（方法、用途各一行），並寫明它們和其他 `/api` 一樣需要擁有者金鑰。
- 「Menu move to a bottom tab bar」那句的 `Menu` 改成 `More`。

### `docs/src/content/docs/how-it-works/agent-runtime.md`
- 在列出 `web_search`、`fetch_content` 的那一列或其下方補一句：設定 `NOD_LADDER_SEARCH` 時這兩個工具先走主機上的 ladder-search，URL 仍只允許公開位址，結果仍以不可信資料包裝，失敗時退回 `pi-web-access`。
- 在工具表加一列 `host_memory_search`：唯讀、需 `NOD_CLAUDE_MEM_AGENT=1`、結果以不可信資料包裝、背景主動工作中不提供。

## 不准做的事
- 不改程式碼與測試。不新增 docs 頁。不在 AGENTS.md 描述功能。
- 不寫入任何真實主機名稱、token、私人記憶內容；範例一律用 `127.0.0.1` 與合成值。
- 不 commit、不 push。
