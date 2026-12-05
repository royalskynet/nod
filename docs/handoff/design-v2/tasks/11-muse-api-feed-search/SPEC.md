# 11 muse-api-feed-search：Feed 與 Search 的彙整 API

## 目標
`GET /api/muse/feed` 把「最近的任務、最近變動的檔案、（開關打開時）claude-mem 近期觀察」合成一條時間序卡片流；`GET /api/muse/search` 在檔名、Goals、Ideas 與（開關打開時）claude-mem 記憶中搜尋。兩者都是即時彙整，不新增任何儲存。

## 前置
工單 06、07、09、10 已完成。

## 做法要點（已決定，不要改方案）
新增 `src/server/muse/feed.ts`；路由在 `registerMuseRoutes` 內註冊。

### 擴充 `MuseDeps`（都是選填，07–10 的呼叫方式仍要能用）
```ts
export type MuseTaskRow = {
  id: string; title: string; status: string; updatedAt: string;
  result?: string | null; now?: string | null;
};
export type MuseDeps = {
  workspace: () => Promise<string | undefined>;
  tasks?: () => Promise<MuseTaskRow[]>;
  memory?: SessionMemory; // src/ports/session-memory.ts
};
```

### `GET /api/muse/feed`
回 `{ cards: MuseFeedCard[], sources: { tasks, files, memory } }`
```ts
type MuseFeedCard = { id: string; title: string; summary: string; time: string; source: 'task' | 'file' | 'memory' };
type SourceState = 'ok' | 'off' | 'unavailable';
```
- tasks：`deps.tasks` 沒給 → `off`。取 `updatedAt` 最新 20 筆；`id: 'task:<id>'`、`title`、`summary` 取第一個非空字串 `result, now, status`（截 200 字）、`time: updatedAt`。
- files：工作區不可用 → `off`。用 07 的 `listFiles(root, undefined, 'all', { limit: 20, match: (file) => file.space !== 'muse' })`（篩選要在取上限之前做，所以一定要用 `match`，不可先拿 500 筆再自己濾）；`id: 'file:<space>/<path>'`、`title: name`、`summary: '<空間顯示名>/<path>'`（`_root` 顯示為 `Home`）、`time: updatedAt`。
- memory：`deps.memory` 沒給 → `off`。`deps.memory.recent(20)`；沒有 `at` 的略過；`id: 'memory:<id>'`、`title`（空字串時用 `Session note`）、`summary` 為 `text` 截 200 字、`time: at`。
- 任何一個來源丟錯 → 該來源標 `unavailable`，其他來源照常回，HTTP 仍 200。
- 合併後依 `time` 新到舊，最多 50 張。

### `GET /api/muse/search?q=<字串>`
- `q` trim 後需 1–200 字，否則 **400**。
- 回 `{ query, files, goals, ideas, memory, sources: { files, memory } }`
  - `files`：`name` 或 `path` 不分大小寫包含 q 的 `MuseFile`，最多 50 筆；用 `listFiles` 的 `options.match` 與 `limit: 50`（先篩選再取上限）。
  - `goals`／`ideas`：`title` 或 `detail` 不分大小寫包含 q 的項目（用 09、10 的讀取函式）。
  - `memory`：`deps.memory.search(q, 10)` 的結果，每筆只留 `kind title text project at`；沒給 memory → 空陣列且 `sources.memory: 'off'`；丟錯 → 空陣列且 `'unavailable'`。
- 不記錄 q 與結果。

### 改 `src/server/composition.ts`（只准改 07 加的那個呼叫）
```ts
registerMuseRoutes(app, {
  workspace: museWorkspace,
  tasks: <沿用 composition 目前傳給 createApp 的 taskLedger 那個函式；若該處沒有可重用的函式就省略這個屬性，並在回報中說明>,
  memory: process.env.NOD_CLAUDE_MEM_UI === '1' ? sessionMemory : undefined,
});
```
`sessionMemory` 是 06 宣告的變數；若它宣告在這個呼叫之後，把宣告往前移，不要重複建立。

回歸測試：把「記憶服務丟錯時 feed 仍回 200 且標 unavailable」加進 `tests/muse-api.test.ts`。

## 不准做的事
- 不新增資料表、排程、背景工作或快取檔。
- 記憶內容不可寫入 log、analytics 或磁碟。
- `composition.ts` 改動不得超過 15 行；不改 `app.ts`、`db.ts`。
- 不加依賴。不寫程式碼註解與 JSDoc。不 commit、不 push。
