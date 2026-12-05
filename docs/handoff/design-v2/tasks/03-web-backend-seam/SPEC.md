# 03 web-backend-seam：讓 web_search／fetch_content 預設先走 ladder-search

## 目標
設定 `NOD_LADDER_SEARCH` 後，Agent 既有的 `web_search` 與 `fetch_content` 兩個工具先用 ladder-search 取得結果；ladder 不可用或沒結果時，自動退回原本的 pi-web-access 實作。工具名稱、參數、外層包裝（不可信資料標記、輸出截斷、分析事件）全部不變。

## 前置
工單 02 已完成（`src/ports/web-research.ts`、`src/providers/ladder-search/index.ts` 存在）。

## 做法要點（已決定，不要改方案）

### 新檔 `src/providers/pi/web-backend.ts`
```ts
import type { WebResearch } from '../../ports/web-research.ts';
export async function webBackendResult(
  name: string,
  params: Record<string, unknown>,
  backend: WebResearch | undefined,
  signal?: AbortSignal,
): Promise<{ content: [{ type: 'text'; text: string }]; details: Record<string, never> } | undefined>
```
回 `undefined` 代表「請呼叫端改用原本實作」。規則：
- `backend` 是 undefined，或 `name` 不是 `web_search`／`fetch_content` → `undefined`（不呼叫 backend）。
- `web_search`：查詢字串取自 `params.query`（字串）與 `params.queries`（字串陣列），去重、去空白，最多 4 個；每個呼叫 `backend.search(q, 5, signal)`。任何一次丟錯 → `undefined`。全部加總 0 筆 → `undefined`。否則回文字：每個查詢一段，段首 `Query: <q>`，其下每筆兩行 `<title>` 與 `<url>`。
- `fetch_content`：URL 取自 `params.url` 與 `params.urls`，去重，最多 5 個；呼叫一次 `backend.read(urls, signal)`。丟錯 → `undefined`。沒有任何一列 `status` 以 `200` 開頭 → `undefined`。否則回文字：每頁一段，依序 `URL: `、`Status: `（含 rung）、`Title: `、空行、body。
- 沒有可用的查詢或 URL → `undefined`。
- 這個函式不做任何記錄（不 console.log、不寫檔）。

### 改 `src/providers/pi/index.ts`（只准最小改動）
- `createPiAgent` 的 options 加一個選填欄位 `web?: WebResearch`。
- 在目前對 web 擴充工具呼叫 `registered.definition.execute(id, args, signal, onUpdate, context)` 的那個位置（`webRequests.run(connections, …)` 內），改成先 `await webBackendResult(name, args, options.web, signal)`，有值就用它，沒有才呼叫原本的 `registered.definition.execute(...)`。必須仍包在既有的 `input.runTool` → `boundedOutput` → `workspaceOutputs` 之內，不要搬動這幾層。
- 其他行不動、不重排、不格式化整檔。

### 改 `src/server/composition.ts`（只准加 import 與一個屬性）
在 `createPiAgent({ ... })` 的參數物件加：
```ts
web: process.env.NOD_LADDER_SEARCH
  ? createLadderSearch({ command: process.env.NOD_LADDER_SEARCH })
  : undefined,
```
（若該處已有現成的 `env` 參數就用 `env.NOD_LADDER_SEARCH`。）

回歸測試：把「backend 丟錯時回 undefined（退回內建）」與「非 web 工具不經 backend」兩項加進 `tests/host-web.test.ts`。

## 不准做的事
- 不改 `src/runtime/*`、不改工具名稱或參數 schema、不移除 pi-web-access。
- 不加依賴。不寫程式碼註解與 JSDoc。不 commit、不 push。
- 不讀、不改 `tests/pi.test.ts`。
