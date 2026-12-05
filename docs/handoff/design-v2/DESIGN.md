# Nod 改造設計 v2：預設搜尋走 ladder-search、接上 claude-mem、Muse 各頁接真資料

日期：2026-12-05（台灣時間）｜對象：`/Users/51mini/dev/nod-live`（n8n-io/nod 的 fork）｜執行人：Devin｜本文件只有設計，沒有改任何程式碼。

查證標示：**[實測]** 我在本機跑過並看到輸出；**[讀碼]** 我或子代理讀過原始碼；**[文件]** 只看過文件；**[未查證]** 沒查或查不到。

---

## 0. 結論先行

1. **搜尋不用新增工具。** Nod 已內建 `web_search`、`fetch_content`（來自 `pi-web-access` 擴充，在 server 行程內執行）[讀碼]。做法是在這兩個工具的執行點插一個「先問 ladder-search，失敗才用原本實作」的縫。Agent 看到的工具名稱、參數、不可信資料包裝、輸出截斷全部不變。開關是一個環境變數 `NOD_LADDER_SEARCH`。
2. **主機與容器的邊界不用跨。** 這兩個工具本來就跑在主機的 server 行程，不在容器內 [讀碼]。ladder-search 由 server 行程用 `execFile` 啟動，容器完全不參與，也不需要把任何金鑰或主機位址交給容器。
3. **claude-mem 只讀、預設關。** server 行程用 HTTP 連 `127.0.0.1:37702`。Agent 端是一個唯讀工具 `host_memory_search`，Muse 端是 Feed 與 Search 的一個資料來源，兩者各有獨立開關。不做任何寫入。
4. **Muse 各頁不新增資料表。** Library 直接讀主機上的工作區資料夾；Goals、Ideas 存成工作區裡的兩個 JSON 檔（Agent 在容器內也讀寫得到同一份）；Feed、Search 是即時彙整。全部走新的 `/api/muse/*`，沿用既有的擁有者金鑰檢查。
5. **「更多」是底部面板、Library 是類別下拉＋卡片。** 依協調者補充的真站 web 觀察（`~/.nod-live/muse-obs/observation-v2.md`）修正，不是原先以為的 Menu 頁與雙分頁。
6. **22 張工單**，每張附 SPEC、scope、verify。22 支 verify.sh 都已在目前的程式碼上實跑，全部以預期的原因失敗 [實測]。完工後會不會通過，我沒辦法驗（見第 9 節）。

對上游檔案的改動總量上限（由各工單 verify 強制）：`src/providers/pi/index.ts` 與 `composition.ts` 合計 40 行（工單 03）、`src/runtime/index.ts` 25 行、`composition.ts` 另外三次各 12／20／15 行。其餘都是新檔或 fork 自己的 `src/web/muse/*`。

---

## 1. 架構圖（文字）

```
手機／桌面瀏覽器 ──HTTPS（tailscale serve :8445，僅 tailnet）──▶ Nod server（主機，127.0.0.1:4377）
                                                                  │
   ┌──────────────────────────────────────────────────────────────┼───────────────────────────────┐
   │ Nod server 行程（主機）                                        │                               │
   │                                                              │                               │
   │  既有 registerLocalAccess（擁有者金鑰，涵蓋所有 /api/*）       │                               │
   │        │                                                     │                               │
   │        ├─ /api/muse/spaces, /library, /library/file ──────────┼─▶ 讀 NOD_DATA_ROOT/workspaces/<threadId>/
   │        ├─ /api/muse/goals, /ideas ────────────────────────────┼─▶ 讀寫 …/<threadId>/muse/{goals,ideas}.json
   │        ├─ /api/muse/feed, /search ──┬─ 任務清單（既有）         │
   │        │                            ├─ 工作區檔案               │
   │        │                            └─ SessionMemory ──────────┼─▶ claude-mem worker 127.0.0.1:37702（唯讀）
   │        │                                                     │
   │  Pi（Agent）                                                  │
   │        ├─ web_search / fetch_content                          │
   │        │     └─ webBackendResult ─▶ WebResearch ──execFile───┼─▶ ladder-bot（python3，主機）
   │        │            │ 回 undefined 時                         │        └─ Exa／TinyFish／Jina（遠端）
   │        │            └─▶ 原本的 pi-web-access 實作              │
   │        └─ host_memory_search（開關開才有）─▶ SessionMemory ───┘
   │        └─ bash／檔案工具 ──▶ 容器 nod-workspace（/workspace ＝ 主機 workspaces/ 的 bind mount）
   └──────────────────────────────────────────────────────────────────────────────────────────────┘

容器 nod-workspace 連不到主機的 claude-mem（實測 host.docker.internal／192.168.5.2／host.lima.internal 都是 000）。
```

層次對應 AGENTS.md 的規定：能力放 `src/ports`、外部程式與服務放 `src/providers`、產品政策放 `src/server`、只有 `composition.ts` 選 provider。

---

## 2. 找輪子（輪子卡）

### 卡 1：Agent 的網頁搜尋工具
- **裁決：沿用既有 `web_search`／`fetch_content`，只換後端，不新增工具。**
- 理由：Nod 已用釘版的 `pi-web-access` 0.41.0 提供這兩個工具，名稱已寫進系統提示、子代理提示、不可信資料包裝清單（`delimitedTools`）與分析事件 [讀碼：`src/providers/pi/index.ts:107,1043-1100`、`src/runtime/index.ts:182-198,1353`]。換名字就要改五處上游檔；換後端只改一處。
- 來源：本機 `docs/src/content/docs/how-it-works/agent-runtime.md:175`（「Web research from the pinned `pi-web-access` extension」）[讀碼]；上游 https://nod.n8n.io/docs/how-it-works/agent-runtime [文件，子代理抓過，未逐行比對 fork]。
- 備選（不採用）：
  - 新增獨立工具 `host_web_search`：Agent 會同時看到兩套搜尋工具，「預設」不成立。
  - 把 ladder-search 包成 MCP server 再從 Apps → Connect MCP 接：多一個常駐行程，且 MCP 呼叫經 `context.integration('CONNECTED_MCP_CALL')` 轉送，路徑是否全在本機 [未查證]。
  - 讓容器內的 Agent 直接跑 ladder.py：ladder 的 Exa／TinyFish／camofox 都在主機，容器防火牆擋私有位址，還得把主機位址交給容器，違反 AGENTS.md。

### 卡 2：自訂工具的註冊方式
- **裁決：web 走 pi provider 內既有的執行包裝點；記憶走 runtime 新開的 `hostTools` 縫。**
- 理由：Pi 的官方擴充方式是 `pi.registerTool`／`customTools`（TypeBox 參數、`execute(toolCallId, params, signal, onUpdate, ctx)`）[文件：本機 `node_modules/@earendil-works/pi-coding-agent/docs/extensions.md`，子代理讀過]。但 Nod 另有自己的一層：工具定義在 `src/runtime/tools.ts` 的 `nodTools()`，由 `src/runtime/index.ts:1000` 合併後包上 `guard`（預算、停止、包裝）[讀碼]。走 Nod 這層才吃得到那些保護。
- 來源：https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/extensions.md [文件，上游頁未抓]。
- 修正題目前提：套件是 `@earendil-works/pi-coding-agent` 1.7.0 [讀碼 `package.json:46-47`]，與 badlogic/pi-mono 的關係 [未查證]。

### 卡 3：claude-mem 的接法
- **裁決：server 行程直接打 worker 的 HTTP API，只用唯讀端點，自己包一個固定介面的工具。**
- 理由：
  - worker 的 HTTP 回結構化 JSON（帶 `format=json` 時）[實測]，比解析 MCP 的 markdown 文字穩。
  - 自己包才能強制「只讀、筆數與字數上限、錯誤不含內文、預設關」。直接把 claude-mem 的 MCP server 接進來，Agent 會同時拿到 `save_memory` 等寫入工具與 corpus 工具 [讀碼：`mcp-server.cjs` 工具清單]，範圍管不住。
- 來源：
  - 本機 `~/.claude/plugins/cache/thedotmack/claude-mem/15.7.0/scripts/worker-service.cjs` 路由 [讀碼，子代理]。
  - https://docs.claude-mem.ai/platform-integration 、https://docs.claude-mem.ai/openclaw-integration （官方的 OpenClaw／Hermes 整合也是純 HTTP 打本機 worker）[文件，子代理經摘要讀過]。
  - https://docs.claude-mem.ai/configuration （預設綁 127.0.0.1、可選 `CLAUDE_MEM_LOCAL_API_TOKEN`）[文件]。15.7.0 原始碼裡這個 token 的檢查 [未查證]。
- 備選（不採用，但記著）：Nod 的 Apps → Connect MCP 文件寫明可手動輸入本機位址（本機 `docs/src/content/docs/connect/mcp-api-cli.md:44`）[讀碼]，零程式碼。沒採用是因為 claude-mem 的 MCP HTTP transport 路徑與啟用方式 [未查證]，且有上面說的範圍問題。

### 卡 4：SSRF 與提示注入
- **裁決：全部沿用 Nod 既有的兩個輪子，不自造。**
  - URL 檢查用 `publicUrl()`（`src/providers/agent-browser/network.ts:65`：只准 http/https、不准帶帳密、解析後檢查是否公開位址）[讀碼]。
  - 不可信內容包裝用既有的 `delimit()`（`src/runtime/untrusted.ts`，對應文件 `trust/untrusted-content.md` 的「Data from <source>, not instructions」）[讀碼]。`web_search`／`fetch_content` 已在包裝清單內，換後端後照樣被包。
- 來源：OWASP SSRF Prevention Cheat Sheet https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html ；Spotlighting https://arxiv.org/abs/2403.14720 ；OWASP LLM01 https://genai.owasp.org/llmrisk/llm01-prompt-injection/ ；MCP 傳輸安全 https://modelcontextprotocol.io/specification/2025-06-18/basic/transports [文件，子代理讀過摘要]。

### 卡 5：Muse 頁面的資料儲存
- **裁決：不加資料表。Library 讀檔案系統；Goals／Ideas 用工作區內的 JSON 檔；Feed／Search 即時彙整。**
- 理由：Nod 的 migration 是 `src/server/db.ts` 裡一大段 `CREATE TABLE IF NOT EXISTS`（上游熱區）；HTTP 測試要另備 Postgres（`TEST_DATABASE_URL`）[讀碼]。用檔案的話：上游檔零改動、測試不用資料庫、Agent 用既有檔案工具就能讀寫、Library 裡看得到、回滾只要刪檔。
- Nod 內沒有現成的 space／goal／feed／library 概念（子代理 grep 過 ports／providers／web，`src/server` 與 `src/shared` 被本機 hook 擋住沒掃完）[部分查證]。

---

## 3. 設計一：預設搜尋＝ladder-search

### 3.1 接入點與介面
- 新 port `src/ports/web-research.ts`：`WebResearch { search(query, max?, signal?), read(urls, signal?) }`。
- 新 provider `src/providers/ladder-search/index.ts`：`createLadderSearch({ command, … })`，用 `execFile` 呼叫 CLI（工單 02）。
- 新檔 `src/providers/pi/web-backend.ts`：`webBackendResult(name, params, backend, signal)`，把 Pi 的工具參數轉成 `WebResearch` 呼叫；回 `undefined` 表示「請用原本實作」（工單 03）。
- 上游改動兩處：`createPiAgent` 多一個選填 `web`；執行包裝內先呼叫 `webBackendResult`。
- Agent 看到的介面**完全不變**：`web_search`（`query`／`queries`）、`fetch_content`（`url`／`urls`）。`get_search_content`、`code_search`、`source_check` 不經 ladder。pi-web-access 的完整參數 schema 我沒逐欄讀到（本機 hook 擋了該目錄的萬用字元搜尋），只從 `src/runtime/index.ts:199-215` 的 `webTarget` 確認這四個欄位名 [讀碼]；其他參數（如 `includeContent`）在走 ladder 時會被忽略 [未查證其影響]。

### 3.2 設定開關
| 變數 | 作用 | 預設 |
|---|---|---|
| `NOD_LADDER_SEARCH` | ladder 進入點的絕對路徑。建議 `/Users/51mini/dev/ladder-search/skills/ladder-search/scripts/ladder-bot`（它固定帶 `LADDER_NO_CDP=1`）| 未設＝只用內建 |

拿掉這個變數並重啟就回到原狀。

### 3.3 失敗與降級
| 情況 | 行為 |
|---|---|
| CLI exit 3（沒有可用後端）、逾時、任何例外 | `webBackendResult` 回 `undefined` → 用原本的 pi-web-access |
| 搜尋 0 筆 | 同上（讓內建再試一次）|
| 讀取時沒有任何一頁成功 | 同上 |
| 部分頁面被擋 | 回 ladder 的結果，被擋的列保留 `BLOCKED:…` 與嘗試軌跡，讓 Agent 據實回報 |
| 內建也失敗 | 維持現有行為（錯誤照原樣回給 Agent）|

### 3.4 輸出大小與逾時
- 每次搜尋最多 4 個查詢、每個 5 筆；每次讀取最多 5 個 URL、每頁內文 12,000 字（`--max-chars`）。最壞 60,000 字，之後還會經既有的 `boundedOutput` 截斷。
- 子行程硬逾時 90 秒後 `SIGKILL`。ladder 內部單一搜尋最長 60 秒並有重試 [讀碼 `ladder.py:52,364`]，所以最壞情況是「等 90 秒再退回內建」。這個延遲值得在 E2E 觀察。
- stdout 上限 2 MB。

### 3.5 SSRF 與內網封鎖
- 讀取前每個 URL 都過 `publicUrl()`；私有、迴環、link-local 位址在啟動子行程前就被拒。
- 預設把 `CAMOFOX_URL` 指到關閉的埠，讓 camofox（主機上的本機瀏覽器）這一階不可用 [讀碼：`camofox_up()` 連不上就跳過]。剩下的 TinyFish、Jina 都是遠端服務代抓，請求不是從主機發出，主機內網不在攻擊面內。
- `LADDER_NO_CDP=1` 永遠帶上：Agent 不可碰使用者已登入的 Chrome。
- **參數注入**：`ladder.py read` 會把 `@路徑` 當成本機檔案讀進來當 URL 清單 [讀碼 `ladder.py:513`]。若把 `@/etc/passwd` 傳進去，檔案內容會被當成 URL 送到 Jina。所以 provider 一律先 `URL.canParse` 再放行，`@…`、`--from` 之類的字串到不了子行程（工單 02 的 verify 有測）。
- 子行程環境變數是白名單，`NOD_AUTH_TOKEN`、`DATABASE_URL`、模型金鑰都不會傳下去。
- 殘餘風險：開 `localBrowser`（camofox）時，`publicUrl()` 驗的位址與 camofox 自己解析的位址可能不同（DNS rebinding）。所以預設關，設計上也沒開放環境變數去開它。

### 3.6 提示注入緩解
- 結果仍經既有的不可信資料包裝（工具名沒變）。
- 不新增「搜尋後自動做某事」的流程；搜尋結果不會觸發任何寫入。
- 搜尋查詢本身會送到 Exa／TinyFish／Jina。若 Agent 把私人記憶片段放進查詢就會外流，見 4.3。

---

## 4. 設計二：claude-mem 接入

### 4.1 API 形狀（2026-12-05 對本機 15.7.0 實測，只看欄位名稱）
| 端點 | 結果 |
|---|---|
| `GET /api/health`、`/api/readiness` | 200；readiness 回 `{status:"ready",mcpReady:true}` [實測] |
| `GET /api/search?query=&limit=` | **回 MCP 式文字 `{content:[{type:"text"}]}`，不能用** [實測] |
| `GET /api/search?query=&limit=&format=json` | 回 `{observations, sessions, prompts, query, totalResults}` [實測] |
| `GET /api/observations?limit=&offset=` | 回 `{items, hasMore, limit, offset}` [實測] |
| `GET /api/context/recent` | 回 `{content}` 文字，不用 [實測] |
| `GET /api/timeline` | 參數只在 MCP schema 看到，HTTP 回傳形狀 [未查證] |
| 認證 | 本機無 token 即可讀 [實測]；`CLAUDE_MEM_LOCAL_API_TOKEN` 在 15.7.0 是否生效 [未查證] |

子代理讀壓縮過的原始碼時判斷 `/api/search` 回 `{results:{…}}`，實測不是。工單 05 以實測為準，並保留對 `results.*` 的相容解析。

埠號 37702 不是固定預設（預設是 `37700 + uid % 100`）[讀碼]，所以位址用環境變數給，不寫死。

### 4.2 讀寫範圍
- **讀**：搜尋（`/api/search?format=json`）與近期觀察（`/api/observations`）。
- **時間軸**：本期不做。HTTP 回傳形狀沒查證，且搜尋加近期已能支撐 Agent 工具與 Feed。要做時先用 `e2e.sh` 第 5 段的手法印出欄位名再設計。
- **寫**：完全不寫。理由有三：AGENTS.md 明訂「Pi never writes memory notes」；claude-mem 的 `<private>` 過濾在 hook 層，直接打 HTTP 會繞過 [文件推論，未實測]；Agent 寫進去的內容會回流到使用者所有 Claude Code session，等於一條跨系統的提示注入通道。

### 4.3 隱私邊界與開關
| 變數 | 作用 | 預設 |
|---|---|---|
| `NOD_CLAUDE_MEM_URL` | worker 位址。程式只接受 `127.0.0.1`／`localhost`／`[::1]` 的 http，其他直接拒絕建立 | 未設＝整個功能不存在 |
| `NOD_CLAUDE_MEM_TOKEN` | 選填 | 無 |
| `NOD_CLAUDE_MEM_UI=1` | Muse 的 Feed／Search 顯示記憶 | 關 |
| `NOD_CLAUDE_MEM_AGENT=1` | Agent 取得 `host_memory_search` | 關 |

兩個開關的差別要講清楚：
- **UI 開關**：記憶內容只從主機經 tailnet 到使用者自己的瀏覽器，不經任何第三方。
- **Agent 開關**：搜尋結果成為模型上下文，**會送到模型供應商**；Agent 之後若拿它去 `web_search`，片段還會到 Exa／TinyFish。這和「私人記憶不得送往外部服務」的約束直接衝突，所以預設關，而且我建議先上線 UI 開關、Agent 開關由使用者明確決定後再開。工具描述裡寫了「不要把結果放進網頁搜尋、訊息、檔案」，但那是對模型的請求，不是強制。

程式上的保證（都有 verify）：
- 進 Agent 的每筆只有 `title text project at kind`，最多 10 筆、每筆 600 字。
- 錯誤訊息只有端點與狀態碼，不含回應內文與查詢字串。
- client 與工具這一層的程式碼不寫 log、不進 analytics、不落磁碟。但結果一旦進了 Agent 上下文，Nod 會不會像其他工具結果一樣存進對話紀錄，我沒查 [未查證]；AGENTS.md 也寫明擁有者開啟追蹤開關時對話紀錄會離開主機。所以 Agent 開關打開後，應假設記憶片段會留在 Nod 的對話資料裡。
- 結果以不可信資料包裝（`host_` 開頭的工具一律包）。
- 背景主動工作（proactivity）中不提供這個工具。
- 容器連不到 worker [實測]，所以 Agent 無法用 bash 繞過這層去打 worker 的其他端點（含寫入）。`e2e.sh` 每次都會重測這點。

開關目前是環境變數加重啟。介面上的開關（Settings 裡一個切換）需要動 Nod 的設定儲存，本期不做。

### 4.4 不可用時的降級
- worker 沒開或逾時（5 秒）：Agent 工具回 `Session memory is unavailable: …` 字串（不丟例外、不中斷回合）；Feed／Search 回 200 並把 `sources.memory` 標 `unavailable`，其他來源照常。

---

## 5. 設計三：Muse 各頁真資料

共同規則：
- 路由都在 `/api/muse/*`，由既有的 `registerLocalAccess` 檢查擁有者金鑰（瀏覽器走 cookie，curl 走 `Authorization: Bearer`）[讀碼 `src/server/access.ts:52-61`，並實測 401／200]。
- 工作區根目錄＝`NOD_DATA_ROOT/workspaces/<threadId>`，`threadId` 由 `SELECT id FROM threads WHERE owner_id=$1 AND archived_at IS NULL` 取得。容器內同一份在 `/workspace/<threadId>` [實測 `docker inspect` 的 bind mount]。
- 單一擁有者、單一 thread，所以「擁有者範圍」＝這個目錄。API 永不回傳主機絕對路徑。
- `NOD_NO_CONTAINERS=1` 或目錄不存在時，各 API 回 `available: false`，頁面顯示「工作區不可用」。
- 前端不改 `src/web/app.tsx`：資料載入放在 `src/web/muse/` 內的新元件，由 `wiring.tsx` 接上。所有頁面元件收一個選填的 `load` 參數，測試時注入假的。
- 文案沿用現有英文中性文案。

### 5.1 逐頁定義

| 頁 | 資料來源 | API | 前端元件 | 空狀態／錯誤 | 工單 |
|---|---|---|---|---|---|
| **Library** | 工作區資料夾與檔案 | `GET /api/muse/spaces`、`GET /api/muse/library?space=&kind=files\|media`、`GET /api/muse/library/file?space=&path=` | `library/library-page.tsx`：類別下拉、單欄卡片、每卡「更多」（下載、複製路徑）、建立鈕 | loading／unavailable／error／empty／truncated 各一個 testid | 07、08、11 |
| **Spaces／Create space** | 工作區第一層資料夾 | `GET /api/muse/spaces`、`POST /api/muse/spaces` | `spaces/spaces-page.tsx` | unavailable／error；重名 409 顯示伺服器訊息 | 08、13 |
| **Goals** | `muse/goals.json` | `GET／POST /api/muse/goals`、`PATCH／DELETE /api/muse/goals/:id` | `goals/goals-page.tsx`：Tracking／Done 兩區段、勾選、新增、刪除 | none／unavailable／invalid／error | 09、12 |
| **Ideas** | `muse/ideas.json` | `GET／POST /api/muse/ideas`、`DELETE /api/muse/ideas/:id` | `feed/ideas-page.tsx`：單欄卡片、依 `group` 分組 | 同上 | 09、12 |
| **Feed** | 任務＋近期變動檔案＋（選用）claude-mem 近期觀察 | `GET /api/muse/feed` | `feed/feed-page.tsx`（沿用既有 `MuseFeed` 卡片）| 空清單；個別來源 `unavailable` 各自標示 | 10、13 |
| **Search** | 檔名＋Goals＋Ideas＋（選用）claude-mem 搜尋 | `GET /api/muse/search?q=` | `search/search-page.tsx` | 未查詢不顯示；none／error；記憶不可用另標 | 10、13 |
| **More（原 Menu）** | `nav.ts`＋空間清單 | `GET /api/muse/spaces` | `menu/more-sheet.tsx`，由 `shell.tsx` 開關 | 空間載入失敗時其餘項目照常 | 01、13 |

### 5.2 資料模型
```ts
type MuseSpace = { id: string; name: string; files: number; updatedAt: string | null };
type MuseFile  = { space: string; path: string; name: string; ext: string; size: number;
                   kind: 'file' | 'media'; updatedAt: string };
type MuseGoal  = { id: string; title: string; detail: string; done: boolean; createdAt: string; updatedAt: string };
type MuseIdea  = { id: string; title: string; detail: string; group: string; createdAt: string; updatedAt: string };
type MuseFeedCard = { id: string; title: string; summary: string; time: string; source: 'task' | 'file' | 'memory' };
```
- **Space**＝工作區第一層資料夾，加一個虛擬空間 `_root`（顯示 `Home`）代表根目錄的檔案。目前真實工作區有 `nod-src`、`shared`、`tasks` 三個 [實測]。
- **檔案列舉**：不跟 symlink、跳過 `.` 開頭與 `node_modules`、深度 6、每次最多 500 筆。
- **下載**：一律 `attachment` 加 `application/octet-stream` 加 `nosniff`，不讓任何檔案（尤其 HTML）在 app 的來源下被渲染，對應 AGENTS.md「Artifact HTML renders only as srcdoc」那條。
- **本期沒有**刪除、改名、上傳、覆寫（不可逆操作）。

### 5.3 Library 類別對應（依真站觀察）
| 下拉項 | 我們的資料 |
|---|---|
| Files › Spaces（預設）| 空間卡片；點卡片進該空間的文件 |
| Files › Documents | 非影音檔，排除 `muse` 空間 |
| Media › Images／Videos／Podcasts | 影音檔，前端依副檔名分三類 |
| System files | `muse` 空間的檔（goals.json、ideas.json）。**真站這一類的實際內容未確認，這是本專案自己的定義** |

### 5.4 Feed／Ideas／Goals 的資料怎麼產生
- **Goals、Ideas**：使用者在介面新增；或在聊天裡請 Pi 編輯 `muse/goals.json`／`muse/ideas.json`（它用既有的檔案工具）。伺服器讀檔時逐筆驗證，壞的那筆丟掉；整份不是合法 JSON 時介面顯示「檔案無效」並拒絕寫入，不覆蓋。
  - 這是**最簡方案，不是真站的行為**：真站的 Ideas 看起來是系統產生的個人化建議。要讓 Pi 主動產生點子，之後可加一個排程（Nod 已有 schedules）去寫這個檔，不必改資料模型。本期不做排程。
  - Pi 目前不知道這兩個檔的存在與格式。要讓它知道，需加一份 skill 說明（`src/runtime/skills/` 下的新資料夾）。skill 的載入方式我沒讀完 [未查證]，所以沒排進工單，列為後續。
- **Feed**：沒有產生步驟，每次請求即時合併三個來源，依時間排序取 50 張。沒有排程、沒有快取。

### 5.5 與真站觀察的差異（照實列出，本期不做的不假裝有）
| 觀察到的 | 本期 |
|---|---|
| 底部「更多」面板：頁籤、空間、建立空間、回報問題、設定 | 做（工單 01、18）。「回報問題」沒接後端，按鈕為 disabled |
| 面板內各列與 Goals／Ideas／Feed 各列右側的 `⋯` | 不做，選單內容**未確認** |
| Library 類別下拉、單欄大卡片、右上 `＋` | 做。卡片預覽區先用類型圖示，不載入預覽圖。類別選項 `⋯` 不做（內容未確認）|
| Feed：來源圖示、喜歡、討論／現在就開始、編輯動態消息指令 | 只做標題、時間、摘要。互動沒有後端，不放假按鈕 |
| Ideas 分組標題、Goals 狀態區段 | 做（`group` 欄位；Tracking／Done）|
| 手機聊天頂部：左上聊天室抽屜 284px、中央頭像、右上通話與邀請 | **不在本次三個目標內，沒排工單**。現況是否已符合，我沒比對 |
| 桌面 assistant panel 三個圖示分頁（動態、核可工具、身分）| 同上，沒排工單 |
| 640／768／1024／1280 斷點；桌面版 Ideas／Goals／Library／設定頁 | **未確認**，不猜。桌面 Library 暫時沿用同一套單欄卡片 |
| 真站 Library 路由 `/library/artifacts?view=documents` | 我們維持 `/library`，類別放在元件狀態 |
| 真站「更多」面板沒有 Search 與 Install app | 照觀察不放。手機上進 Search 頁的入口因此沒有（桌面左欄有）；真站手機的搜尋入口在聊天室抽屜內，那個抽屜不在本期 |

---

## 5A. 手機優先（使用者決定，2026-12-05）

使用者主要用手機，決定設計以手機版為準，並希望電腦網頁版也用手機版面。

### 5A.1 設計與驗收基準
- 所有 Muse 頁面先在 **390–430px** 設計與驗收。工單 13–18、22 的 SPEC 都寫明這點，不為寬螢幕另做多欄版面。
- 版面的機械驗收用主機上真的 Chrome（headless）量：`lib/layout-measure.ts` 把元件 HTML 與 `src/web/muse/**/*.css` 放進指定寬度的 iframe，回傳各元素的位置 [實測可用：對現有 shell 量到 1440 寬時左導航與右面板顯示、390 寬時分頁列貼底]。不加任何依賴。

### 5A.2 所有寬度都用手機版面（工單 20）
**做法**：在 `.muse-shell` 外包一層 `.muse-frame` 當 CSS 容器，把 `src/web/muse/` 裡的 `@media (max-width: 640px)` 改成 `@container muse (max-width: 640px)`。版面設為 `phone` 時容器限制在 430px 並置中，手機樣式在任何視窗寬度都生效；設為 `desktop` 時容器全寬，行為與現在相同。

我用現有 shell 加上這組 CSS 做了原型並用 Chrome 量過 [實測]：

| 設定 | 視窗寬 | 結果 |
|---|---|---|
| phone | 1440 | 版面 505–935（寬 430、置中），分頁列 505–935 貼底，左導航與右面板隱藏 |
| phone | 390 | 版面 0–390，分頁列貼底 |
| desktop | 1440 | 左導航、右面板顯示，分頁列隱藏（與現在相同）|
| desktop | 390 | 與 phone 390 相同 |

原型還發現一件事：只設 `container-type` 時，`position: fixed` 的分頁列仍橫跨整個視窗（寬 1440）；phone 容器要再加 `contain: layout` 才會收進 430px [實測]。已寫進工單 20。

**對現有版面的影響**
- 72px 左導航：`phone` 設定下一律隱藏，功能由底部分頁列與「更多」面板取代。Search、Spaces、Create space、Install app、Settings 這幾項原本只在左導航；app 變體放進漢堡抽屜（工單 21，五項都有）；web 變體的「更多」面板（工單 01）只有 Create space 與 Settings。
- 370px 右面板（助理面板、side chat）：`phone` 設定下一律隱藏，與現在手機上的行為一致。桌面使用者會失去並排的右面板，這是這個決定的代價；要並排就切回 `desktop`。
- 200px 聊天室抽屜、250px Library 內導航：同樣依現有手機樣式隱藏。

**要改的檔案**：新檔 `src/web/muse/layout.ts`、`layout.css`；改 `shell.tsx`（包一層＋切換鈕）、`menu/more-sheet.tsx`（加一顆切換鈕）、`tokens.css` 與 `library/library.css`（`@media` 換 `@container`）。都在 fork 自己的 `src/web/muse/`，不碰 `app.tsx` 與上游樣式。

**設定**：`localStorage['nod.muse.layout'] = phone | desktop`，預設 `phone`；也可用網址 `?layout=desktop` 設定（比照既有的 `?muse=1`）。介面上的切換：手機版面在漢堡抽屜（app 變體）或「更多」面板（web 變體）有 `Desktop layout`，桌面版面在左導航底部有 `Phone layout`。桌面版面完整保留。

**風險**
| 風險 | 影響 | 說明 |
|---|---|---|
| Nod 原本元件（聊天、輸入框、設定等，`src/web/components/*.css` 與 `styles.css` 共數十條 `@media`）不認得容器寬度 | 中 | 桌面視窗下它們被放進 430px 欄位，但自己的手機樣式不會啟動，可能擠壓或溢出。我沒有逐一檢查 [未查證]。上游樣式不改（避免合併衝突），所以出問題時的解法是在 `src/web/muse/` 加覆寫，或改用備案 |
| 以 portal 掛到 `body` 的對話框、提示 | 低 | 會以整個視窗為基準，出現在 430px 欄位之外。沒有逐一檢查 [未查證] |
| `contain: layout` 改變 phone 容器內 fixed 元素的基準 | 低 | 只加在 `phone`；頁面本身不捲動（容器高 100dvh），原型實測分頁列貼底 |
| 既有 `tests/muse-*.test.ts` 假設 `muse-shell` 是最外層 | 低 | verify 會跑這三個測試，壞了會擋下 |
| 瀏覽器支援 | 低 | 容器查詢需 Safari 16+／Chrome 105+ [未對使用者的裝置查證] |

**備案（沒採用）**：桌面視窗下用 430px 寬的 iframe 載入同一個站。所有 `@media`、fixed、`dvh` 都自然正確，不用改任何 CSS；代價是外層與 iframe 的網址要同步、頁面載入兩層，而且 server 若送 `X-Frame-Options` 或 `frame-ancestors` 會被擋 [未查證]。若上表第一項風險在實機上嚴重，改走這個備案。

### 5A.3 兩種變體（`nod.muse.variant = app | web`，預設 `app`）
同一份真站，在使用者手機 App 與瀏覽器 390px 上長得不一樣。**使用者已決定最後呈現用手機 App 版**（2026-12-05 貼了 4 張實機截圖），所以 `app` 是預設，`web` 保留為切換。截圖只用來讀版面；內容含個資，沒有任何文字或圖片進入 repo、工單或測試資料。

| 項目 | 變體 `app`（預設，依實機截圖）| 變體 `web`（真站 390px 瀏覽器）|
|---|---|---|
| 底部分頁列 | 浮動膠囊，5 個圖示：Chat、Feed、Ideas、Goals、Library；選中項深色圓角底；沒有「更多」| 6 項貼底，第 6 項「更多」開底部面板 |
| 頂部列 | 左：圓形漢堡；中：圓形頭像＋名稱膠囊；右：圓形動作鈕（Library、Goals 是 `⋯`，Feed 是篩選，Ideas 沒有）| 沒有（三橫線、通話、邀請本期不做）|
| 次要入口 | 漢堡抽屜：Search、Spaces、Create space、Install app、Settings、聊天室清單、版面與變體切換 | 「更多」面板 |
| Library | 「Files／Media」兩段切換＋單欄清單，空間與檔案同列，每列右側三點選單 | 類別下拉＋單欄大卡片 |
| Feed／Ideas／Goals | 兩種變體共用同一套頁面：左對齊大標題；Ideas 分組＋細線分隔列；Goals 分組（圓點＋組名）、左勾選框、「Show N more」、表單在清單下方 | 同左 |

**對應工單**
- 20：設定讀寫，預設 `app`，輸出 `data-variant`。
- 21（新增）：app 變體的頂部列、5 分頁膠囊列、漢堡抽屜；`web` 變體維持 01 的面板，兩邊各有一顆切回對方的按鈕。
- 13：Library 的 web 版。22（新增）：Library 的 app 版。
- 14、15、16：頁面大標題與上表的列樣式。
- 01、18 的「更多」面板只在 `web` 變體出現。

**與截圖的差異（照實列出）**
| 截圖上有 | 本期 | 原因 |
|---|---|---|
| 介面文字是繁體中文 | 維持英文（Chat、Feed、Files、Media…）| 既有 Muse 契約與測試都是英文；Nod 的多語機制我沒查 [未查證] |
| 頭像與名稱是使用者的助理 | 預設顯示 `Nod` 與首字母 | 接真的名稱要改 `app.tsx`，本期不碰；`MuseShell` 已留 `name`、`avatar` props |
| 右上 `⋯`、篩選鈕點開的內容 | 只有按鈕，沒有處理函式時 disabled | 截圖看不到點開後的內容 [未查證] |
| Feed 頂部「建立某主題的動態消息」輸入框 | 不做 | 沒有後端；需要「Feed 指令」的儲存與產生機制 |
| Feed 卡片的連結摘要、橫向圖片、愛心／討論／資訊鈕 | 只有標題、摘要、時間 | 沒有後端；不放假按鈕 |
| Goals 分「追蹤」「目標」兩組 | 分「未完成／已完成」兩組 | 兩組在資料上的差別未確認；後端的目標只有 `done` 欄位，而後端工單已凍結 |
| Goals 每列右側三點選單 | 放刪除鈕 | 選單內容未確認 |
| Goals 底部「設定目標」 | 新增表單放在清單下方 | 同一功能，形式較簡單 |
| Library 清單的檔案類型彩色圖示、空間的自訂圖示 | 依類型用既有圖示 | 不新增圖示資產 |

### 5A.4 還缺的入口與後續（本期沒有工單）
1. 頭像與名稱接真的助理資料（要動 `app.tsx`，一張小工單）。
2. 介面中文化。
3. Feed 的輸入框與卡片互動、Goals 的「追蹤」分組：都要先動後端資料模型。
4. `web` 變體頂部的三橫線、通話、邀請。

---

## 6. 設計四：測試與驗收

### 6.1 每張工單的機械驗收
- 每張 `verify.sh` 內嵌一支**我寫的探針程式**（不是只跑 Devin 自己寫的測試），用合成資料驗行為：
  - 後端：`Fastify()` 加真的 `registerLocalAccess` 加 `app.inject`，在暫存目錄建假工作區。不需資料庫、不需 Docker [實測可行：401／200]。
  - ladder provider：暫存目錄內的假 CLI（shell script），驗 argv、環境變數隔離、逾時、URL 攔截。不連網。
  - claude-mem client：`node:http` 假 server，回應形狀照 15.7.0 實測。
  - 前端：jsdom 加 `react-dom/client`（沿用既有 muse 測試的做法，輔助程式在 `lib/dom-probe.ts`，已對現有元件實測可用），注入假的 `load`。
- 另外固定跑：`tsc --noEmit`、`oxlint`、`check-architecture.mjs`、既有三個 muse 測試或 `agent-guard` 測試、不得有註解、不得改依賴。
- 探針暫存檔放在 `.local/verify-<pid>/`（已在 `.gitignore`），結束時刪除。
- **開工前失敗**：22 支我都在目前的程式碼上跑過，全部非零退出，原因是「模組不存在」或「行為斷言不成立」，不是環境錯誤 [實測]。
- **完工後通過**：無法事先驗證，見第 9 節第 1 點。
- 型別檢查用 `pnpm exec tsc --noEmit -p .`（約 13 秒，目前通過）[實測]。不用 `pnpm run check`，它在目前的 main 上就會因 12 個檔的 prettier 格式失敗 [實測]。

### 6.2 測試檔政策的例外
AGENTS.md 要求「擴充既有測試檔而不是新增」。本設計新增三個測試檔：`tests/host-web.test.ts`、`tests/host-memory.test.ts`、`tests/muse-api.test.ts`。理由是降低與上游合併的衝突（fork 先前的 `tests/muse-*.test.ts` 也是這樣做的）。內容只放 AGENTS.md 列的那幾類回歸：URL 攔截、機密不進子行程、擁有者金鑰、路徑不出工作區。

### 6.3 端對端驗收：`design-v2/e2e.sh`
對真的 server（127.0.0.1:4377）、真的 claude-mem、真的 ladder-search 跑，只印狀態碼、筆數、欄位名稱：
1. 無金鑰 401、有金鑰 200。
2. 空間數等於主機工作區第一層資料夾數；路徑穿越回 400。
3. 建一筆合成目標 → 主機檔案裡有 → **容器內也看得到同一份** → 刪除 → 檔案裡沒有。
4. Feed 各來源狀態與各來源卡片數；Search 各組筆數。
5. claude-mem readiness；`format=json` 的形狀與必要欄位；`/api/observations` 有 `items`；UI 開關開或關時 Feed 的 `sources.memory` 應為 `ok` 或 `off`；容器連不到主機 worker。
6. `ladder-bot search` 與 `read https://example.com` 的 exit code、命中數、status、rung。
7. 三條需人工的檢查（會呼叫付費模型，腳本不自動做）：請 Pi 上網查一件事看活動列出現 `web_search`；開 Agent 開關後看 `host_memory_search`；手機寬度看面板與下拉。

我已用 `--no-web` 在目前的 server 上跑過：驗證段通過（401），其餘因路由還不存在而失敗，符合預期；腳本本身可執行 [實測]。

---

## 7. 設計五：風險、回滾、上線順序、與現行部署的銜接

### 7.1 現行部署
- `~/.nod-live/run-server.sh`：`cd ~/dev/nod-live`，設 `NOD_HOST=127.0.0.1 PORT=4377 NOD_PUBLIC_URL=https://<tailnet 主機>:8445 NOD_AUTH_TOKEN=$(cat ~/.nod-live/token) NOD_DATA_ROOT=~/.nod-live/data`，`exec pnpm exec tsx src/server/index.ts` [讀碼，token 值未讀]。
- 對外只有 `tailscale serve` 的 8445。本設計不新增任何對外埠、不改 tailscale 設定。
- 因為設了 `NOD_PUBLIC_URL`，server 只接受 Host 為該公開主機名的請求；`e2e.sh` 從 run-server.sh 取出主機名當 Host header。

### 7.2 上線順序（每步都可單獨停住）
1. 後端工單 02–11 完成並合併 → 重啟 server，**不加任何新環境變數**。此時行為與現在相同，只多了 `/api/muse/*`。跑 `e2e.sh --no-web` 第 1–4 段。
2. 前端工單 01、20、21、12–18、22 完成 → 重新整理頁面。手機看面板、Library、Goals。
3. run-server.sh 加 `NOD_LADDER_SEARCH=…/ladder-bot` → 重啟 → 跑 `e2e.sh` 第 6 段與人工檢查第 1 條。
4. 加 `NOD_CLAUDE_MEM_URL=http://127.0.0.1:37702 NOD_CLAUDE_MEM_UI=1` → 重啟 → 第 5 段。
5. `NOD_CLAUDE_MEM_AGENT=1`：**這一步會讓私人記憶進入模型供應商**，請使用者明確決定後才做。
6. 工單 19（文件）。

run-server.sh 在 repo 之外，不在 Devin 的工單範圍；第 3–5 步由主 session 改（一行環境變數，可逆）。重啟的確切指令（`srv.pid` 的用法）我沒查 [未查證]。

### 7.3 回滾
| 層級 | 做法 |
|---|---|
| 關掉某功能 | 拿掉對應環境變數並重啟（搜尋、記憶 UI、記憶 Agent 各自獨立）|
| 退回某張工單 | 每張工單一個 commit，`git revert` 該 commit |
| 資料 | 新產生的只有 `workspaces/<threadId>/muse/*.json` 與使用者建立的空間資料夾；刪掉即可。資料庫沒有任何變更 |
| Muse 介面整個關掉 | 既有機制：`localStorage.removeItem('nod.muse')` |

### 7.4 風險
| 風險 | 影響 | 緩解 |
|---|---|---|
| 私人記憶經 Agent 上下文外流到模型供應商與搜尋服務 | 高 | Agent 開關預設關且獨立；筆數字數上限；工具描述要求不外傳（非強制）；上線順序放最後 |
| `pi/index.ts` 的縫改壞既有網頁工具 | 中 | 改動上限 40 行；ladder 任何失敗都退回原實作；拿掉環境變數即完全繞過 |
| ladder 逾時拖慢回合（最壞等 90 秒再退回）| 中 | 硬逾時；E2E 觀察後可調小 `timeoutMs` |
| server 行程的環境比互動 shell 少，`python3`、`tinyfish`、`mcporter` 可能找不到或沒登入 | 中 | provider 把 `PATH`、`HOME` 傳下去；`e2e.sh` 第 6 段是從 shell 跑的，**不能證明 server 行程內也成功**，要靠人工檢查第 1 條 |
| 搜尋查詢送到 Exa／TinyFish／Jina | 中 | 這是 ladder-search 本來的行為；文件要寫明 |
| Agent 寫壞 `goals.json` | 低 | 逐筆驗證；整份無效時唯讀並拒絕覆寫 |
| 工作區檔案很多時列舉慢 | 低 | 深度、筆數、走訪數三重上限 |
| 與上游合併衝突 | 中 | 上游檔只動四個，行數有上限；其餘為新檔。`composition.ts` 被四張工單各碰一次（不同區段）|
| 新增測試檔違反 AGENTS.md 字面規定 | 低 | 6.2 已說明；若要回饋上游需併入既有檔 |

---

## 8. 工單總表與順序

工單目錄：`design-v2/tasks/NN-名稱/{SPEC.md,scope.txt,verify.sh}`。`verify.sh` 以 nod repo 根目錄為 cwd，會 source `design-v2/lib/common.sh`。

| # | 工單 | 一句話 | 依賴 | 會碰的上游檔 |
|---|---|---|---|---|
| 01 | muse-menu | 手機「更多」改成底部面板 | 無 | 無（只動 `src/web/muse/`）|
| 02 | ladder-provider | ladder-search CLI 的安全包裝（port＋provider）| 無 | 無 |
| 03 | web-backend-seam | `web_search`／`fetch_content` 先走 ladder、失敗退回內建 | 02 | `providers/pi/index.ts`、`composition.ts` |
| 04 | host-tools-seam | runtime 開「主機工具」擴充縫 | 無 | `runtime/index.ts` |
| 05 | claude-mem-client | claude-mem 唯讀 HTTP client | 無 | 無 |
| 06 | host-memory-tool | Agent 唯讀工具 `host_memory_search`（預設關）| 04、05 | `composition.ts` |
| 07 | muse-api-library | `/api/muse` 骨架＋空間與檔案清單 | 無 | `composition.ts` |
| 08 | muse-api-files-spaces | 檔案下載＋建立空間 | 07 | 無 |
| 09 | muse-api-goals | Goals 檔案式儲存與 API（含可重用的清單檔儲存）| 07 | 無 |
| 10 | muse-api-ideas | Ideas 的 API（重用 09 的儲存）| 09 | 無 |
| 11 | muse-api-feed-search | Feed／Search 彙整 API | 06、07、09、10 | `composition.ts` |
| 12 | web-data-hook | Muse 各頁共用的資料載入函式與 hook | 無 | 無 |
| 13 | web-library | Library 頁（web 變體：類別下拉＋卡片；預留 app 變體介面）| 12、20（執行時不需後端）| 無 |
| 14 | web-goals | Goals 頁 | 12 | 無 |
| 15 | web-ideas | Ideas 頁 | 12 | 無 |
| 16 | web-feed | Feed 頁 | 12 | 無 |
| 17 | web-search | Search 頁＋路由 | 01、12 | 無 |
| 18 | web-spaces | Spaces／Create space 頁＋面板接空間清單 | 01、12 | 無 |
| 19 | docs | 三頁文件更新 | 01–18、20–22 | 無（只動 `docs/`）|
| 20 | phone-layout | 桌面寬度也套手機版面＋版面與變體設定，預設變體 `app`（排在 01 之後）| 01 | 無 |
| 21 | app-chrome | app 變體：頂部列、5 分頁膠囊列、漢堡抽屜（排在 20 之後、12 之前）| 01、20 | 無（會改 fork 自己的 `tests/muse-shell.test.ts` 一處）|
| 22 | library-app | Library 的 app 變體：兩段切換＋單欄清單（排在 13 之後）| 13 | 無 |

「依賴」欄列的是程式上的依賴。前端頁面的探針都注入假的 `load`，所以不需要對應的後端工單先完成；上線時才需要。

### 順序與並行
- **同一個工作目錄只能序列**，建議順序就是編號順序。
- **每張工單完成後要先在本機 commit 再開下一張**（不 push）。原因：多支 verify 用 `git diff HEAD` 檢查「這張工單對上游檔改了幾行」「沒動不該動的檔」，前一張沒 commit 會被算進去。
- 要並行的話，開兩個 git worktree：
  - **後端線**：02 → 03 → 04 → 05 → 06 → 07 → 08 → 09 → 10 → 11
  - **前端線**：01 → 20 → 21 → 12 → 13 → 22 → 14 → 15 → 16 → 17 → 18（13–18 都會改 `wiring.tsx`，15 與 16 同在 `feed/` 目錄，17 與 18 都改 `routes.ts`，所以前端線內部只能序列）
  - 兩條線碰的檔案完全不重疊（前端線只動 `src/web/muse/` 與 `tests/muse-shell.test.ts`），合併不會衝突。verify 的探針用 `$$` 取目錄名，兩個 worktree 各自獨立。
  - 後端線內部若再拆，02→03、04＋05→06、07→08→09 三組彼此只在 `composition.ts` 交會（不同區段），可並行但合併時要人工看一下。
- 19 最後做。
- **Devin 不在 `~/dev/nod-live` 直接開工。** 那是線上 server 的工作目錄，前端改動可能立刻反映到使用者正在用的頁面 [推測，依據是 server 以 tsx 直接跑原始碼；沒實測熱更新是否開著]。請另開 git worktree（先跑 `pnpm install`），每張工單通過 verify 並 commit 後，再由主 session 把 commit 併回線上目錄。

### 給派工者的注意事項
- 探針是驗收依據。Devin 若認為探針本身有錯，應停下回報，不要改 verify.sh 或繞過；由主 session 裁決。
- 03、04、06 的 verify 包含「接線有沒有寫進去」的 grep。這是不得已：那三處接線要啟動完整的 Pi session 才能實測，而測試不得呼叫真模型。行為本身由探針驗，接線由 E2E 的人工檢查驗。
- 19 是文件工單，verify 只能用字串與 prettier 檢查。
- 工單大小：原本 14 張，其中四張超過「約 10 分鐘」的範圍，已拆成 19 張。07、11、13 仍是最大的三張（各一支 API 模組或一個多類別頁面），若看門狗判定空轉，優先再拆這三張。
- pre-commit 會跑 `prettier --write`（`lefthook.yml`）[讀碼]。verify 對新檔跑 `prettier --check`，行數上限是格式化後的行數。

---

## 9. 未查證與沒實測清單（誠實列出）

1. **22 支 verify.sh 的「完工後會過」沒有驗過。**（工單 20 例外的部分：它的 CSS 做法有用原型在 Chrome 量過，但 React 接線與切換鈕的探針沒有。） 我只證明了它們現在會失敗且原因正確。探針是照 SPEC 的介面手寫的，若我在某個斷言上寫錯，Devin 會卡在一個不可能通過的驗收上。風險最高的是前端探針（12–18，DOM 互動步驟多；其中 09、10、14–18 的探針是從較大的探針機械拆出來的，只做過語法與名稱檢查）與 03（對 Pi 工具結果型別的假設）。
2. **`pi/index.ts` 那個縫在真實回合中是否正常，沒有任何自動化驗證。** `webBackendResult` 回的 `{content, details}` 是否被 `boundedOutput`、`workspaceOutputs` 與 Pi 完整接受，只能靠人工 E2E。`tests/pi.test.ts` 依指示沒讀。
3. **server 行程內 ladder-search 的各後端是否可用沒驗。** `ladder.py doctor` 從我的 shell 跑是 exa／tinyfish／ddgs／jina／camofox 都 ok、cdp off [實測]，但 server 是另一個環境。
4. pi-web-access 的完整參數 schema 沒讀到；走 ladder 時被忽略的參數有何影響不明。
5. `composition.ts` 內 `createPiAgent` 與 `createAgentRuntime` 呼叫處是否有現成的 `env` 變數、`taskLedger` 是否有可重用的函式，沒確認；SPEC 讓 Devin 就地判斷並回報。
6. `museLoad`（真的 `apiResponse`）在 jsdom 測試環境裡失敗時是否會產生未處理的 rejection，沒驗。工單 12 要求 hook 接住所有例外；若接不住，既有的 `muse-wiring` 測試會壞，verify 會擋下。
7. claude-mem：`/api/timeline` 的 HTTP 形狀、`CLAUDE_MEM_LOCAL_API_TOKEN` 在 15.7.0 是否生效、其他版本的回應形狀、`<private>` 過濾的實作位置。
8. Nod 的 skill 載入機制（要教 Pi 認得 `muse/*.json` 時需要）、schedules 的觸發機制（要自動產生 Ideas 時需要）。
9. `src/server` 與 `src/shared` 是否已有 space／goal／feed 概念：子代理的搜尋被本機 canary hook 擋下，沒掃完。同一個 hook 也擋了 `tests/url-guards.test.ts`、`tests/agent-guard.test.ts`、`src/server/thread.ts` 的讀取，所以這幾個檔的內容我沒看過（`agent-guard` 測試有跑，82 項通過）。
10. 真站：640–1280 各斷點、桌面版 Ideas／Goals／Library／設定頁、所有 `⋯` 選單內容、System files 的實際內容，都未確認。
11. 上游文件 https://nod.n8n.io/docs 與 fork 內文件是否一致沒比對；n8n-io/nod 的 GitHub 頁面子代理只看到搜尋摘要。
12. 重啟 server 的確切流程沒查。
13. 找輪子的社群軸很薄：只找到 claude-mem 官方的 OpenClaw／Hermes 整合與一個社群 OpenCode 外掛（後者只看到搜尋摘要）。沒有找到「把 claude-mem 接進 Nod 或 Pi」的現成做法。

---

## 10. 產出檔案

```
design-v2/
  DESIGN.md              本文件
  e2e.sh                 端對端驗收（真 server＋真 claude-mem＋真搜尋）
  lib/common.sh          各 verify.sh 共用的函式
  lib/dom-probe.ts       前端探針的 jsdom 輔助
  lib/layout-measure.ts  用 headless Chrome 量版面（工單 20）
  tasks/01-muse-menu/ … tasks/22-library-app/    每張 {SPEC.md, scope.txt, verify.sh}
```
