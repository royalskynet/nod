# 05 claude-mem-client：claude-mem worker 的唯讀 HTTP client

## 目標
新增 port `SessionMemory` 與 provider `createClaudeMem`，只讀地查詢主機上 claude-mem worker（HTTP，僅 loopback）。本工單不接線。

## 背景（2026-12-05 對本機 claude-mem 15.7.0 實測，只看欄位名稱、沒讀內容）
- `GET /api/readiness`：就緒回 200。
- `GET /api/search?query=…&limit=…`：**不帶 `format=json` 時回的是 MCP 式文字 `{ content: [{ type: 'text', … }] }`，不能用。** 帶 `format=json` 才回結構化 JSON，頂層鍵為 `observations`、`sessions`、`prompts`、`query`、`totalResults`。
  - observation 列有：`id title subtitle narrative text type project created_at created_at_epoch facts concepts files_read files_modified …`
  - session 列有：`id request learned completed investigated next_steps notes project created_at created_at_epoch …`
  - prompt 列有：`id prompt_text project created_at created_at_epoch …`
- `GET /api/observations?limit=…&offset=…`：回 `{ items: [...], hasMore, limit, offset }`。
- 其他版本的形狀未查證，所以解析仍要寬鬆：缺欄位不丟錯，照下面的候選順序取值。

## 做法要點（已決定，不要改方案）

### 新檔 `src/ports/session-memory.ts`
```ts
export type SessionMemoryItem = {
  id: string;
  kind: 'observation' | 'session' | 'prompt';
  title: string;
  text: string;
  project?: string;
  at?: string;
};
export interface SessionMemory {
  ready(): Promise<boolean>;
  search(query: string, limit?: number, signal?: AbortSignal): Promise<SessionMemoryItem[]>;
  recent(limit?: number, signal?: AbortSignal): Promise<SessionMemoryItem[]>;
}
```

### 新檔 `src/providers/claude-mem/index.ts`
```ts
export function createClaudeMem(options: {
  url: string;
  token?: string;
  timeoutMs?: number; // 預設 5000
  maxItems?: number;  // 預設 20
  maxChars?: number;  // 預設 600（每筆 text 上限）
}): SessionMemory
```
規則：
1. 建立時驗證 `url`：protocol 必須 `http:`，hostname 必須是 `127.0.0.1`、`localhost` 或 `[::1]`，不得有 username／password，否則丟 `Error`。這個 client 永遠不連 loopback 以外的位址。
2. 用全域 `fetch`，每次請求帶 `AbortSignal.timeout(timeoutMs)`（與呼叫端 signal 合併），`redirect: 'error'`。有 `token` 時加 `authorization: Bearer <token>`。
3. `ready()`：`GET /api/readiness` 回 200 → true；其他狀態或任何錯誤 → false（不丟錯）。
4. `search(query, limit = 10)`：query trim 後截到 300 字，空字串直接回 `[]` 不發請求；limit 夾在 1–`maxItems`。`GET /api/search?query=<q>&limit=<n>&format=json`（三個參數都要帶，順序如上）。依序把頂層的 `observations`（kind `observation`）、`sessions`（`session`）、`prompts`（`prompt`）轉成 item；頂層沒有時改看 `results.observations` 等（相容其他版本）；某個 bucket 不存在或不是陣列就略過。回應只有 `content` 而沒有任何 bucket 時丟 `Error('claude-mem /api/search returned an unsupported shape')`。
5. `recent(limit = 10)`：`GET /api/observations?limit=<n>&offset=0`；回應可能是 `{ items: [...] }`（15.7.0 實測）、`{ observations: [...] }` 或直接是陣列，三種都接受；kind 一律 `observation`。
6. 每列轉換（列不是物件就略過）：
   - `id`：`String(row.id)`；沒有 id 就略過該列。
   - `title`：依序取第一個非空字串 `title, subtitle, request, prompt_text, text, narrative`，截 120 字；都沒有用 `''`。
   - `text`：依序取第一個非空字串 `narrative, text, summary, learned, completed, prompt_text, request`，截 `maxChars` 字；都沒有用 `''`。
   - `project`：`row.project` 是非空字串才帶。
   - `at`：`row.created_at` 是可解析的日期字串就轉 ISO；否則 `row.created_at_epoch` 是數字就轉 ISO（大於 `1e12` 視為毫秒，否則視為秒）；都沒有就不帶。
7. 非 2xx 或回應不是 JSON：丟 `Error`，訊息格式 `claude-mem <path> failed: HTTP <status>` 或 `claude-mem <path> returned invalid JSON`。**錯誤訊息與任何記錄都不得包含回應內文或 query**（內容是使用者私人記憶）。
8. 這個檔不做任何 console 輸出、不寫檔、不快取到磁碟。

回歸測試：新增 `tests/host-memory.test.ts`（node:test），用測試內自建的 `node:http` 假 server 與合成資料，至少涵蓋「非 loopback 位址被拒」「錯誤訊息不含回應內文」。不得連真的 claude-mem。

## 不准做的事
- 不實作任何寫入端點（`/api/memory/save`、`/api/sessions/*` 一律不碰）。
- 不改既有檔、不接線（06 的事）、不加依賴。
- 不寫程式碼註解與 JSDoc。不 commit、不 push。不讀 `~/.claude-mem` 與任何真實記憶內容。

## 審查退回（第 1 輪，必須逐點處理）
- `src/providers/claude-mem/index.ts:135`、`:146`：`ready()` 使用接受所有 2xx 的 `fetchJson()`，因此 HTTP 201、202 搭配合法 JSON 也會回 `true`。違反 `task/SPEC.md:47`「只有 200 回 true」的要求。
- `src/providers/claude-mem/index.ts:66`：只檢查 epoch 為有限數字，未檢查日期範圍。例如 `created_at_epoch: 1e20` 會在 `:67` 的 `toISOString()` 拋出 `RangeError`，讓整次查詢失敗。未符合 `task/SPEC.md:55` 日期正規化與寬鬆解析要求。
- 其餘審查：完整 diff 僅新增允許範圍內三個檔案，未見驗收繞過、既有測試刪改、接線、寫入端點或真實憑證。合成資料與錯誤隱私檢查見 `tests/host-memory.test.ts:104`。

REASON: ready 狀態判斷違反明確規格，日期解析另有使整次查詢失敗的邊界錯誤。
VERDICT: REJECT

## 審查退回（第 1 輪，必須逐點處理）
- `src/providers/claude-mem/index.ts:135`、`:146`：`ready()` 使用接受所有 2xx 的 `fetchJson()`，因此 HTTP 201、202 搭配合法 JSON 也會回 `true`。違反 `task/SPEC.md:47`「只有 200 回 true」的要求。
- `src/providers/claude-mem/index.ts:66`：只檢查 epoch 為有限數字，未檢查日期範圍。例如 `created_at_epoch: 1e20` 會在 `:67` 的 `toISOString()` 拋出 `RangeError`，讓整次查詢失敗。未符合 `task/SPEC.md:55` 日期正規化與寬鬆解析要求。
- 其餘審查：完整 diff 僅新增允許範圍內三個檔案，未見驗收繞過、既有測試刪改、接線、寫入端點或真實憑證。合成資料與錯誤隱私檢查見 `tests/host-memory.test.ts:104`。

REASON: ready 狀態判斷違反明確規格，日期解析另有使整次查詢失敗的邊界錯誤。
VERDICT: REJECT
必須實際修改 scope 內檔案以處理意見（驗收會比對內容雜湊）；不得刪弱既有測試；不要建立 task/ 底下的新檔。
