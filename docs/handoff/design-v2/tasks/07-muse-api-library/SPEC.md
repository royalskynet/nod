# 07 muse-api-library：/api/muse 路由骨架＋空間與檔案清單（唯讀）

## 目標
新增 `/api/muse/spaces` 與 `/api/muse/library`，列出擁有者工作區（主機上 `NOD_DATA_ROOT/workspaces/<threadId>`）裡的真實資料夾與檔案。

## 資料模型（已決定）
- **Space（空間）**＝工作區根目錄下的第一層資料夾。另有固定的虛擬空間 `_root`（顯示名 `Home`），代表直接放在根目錄的檔案。
- Space id 規則：`_root`，或符合 `/^[A-Za-z0-9][A-Za-z0-9 ._-]{0,63}$/` 的資料夾名。不符合規則的資料夾、以 `.` 開頭的資料夾、symlink 都不是 Space。
- 檔案列舉規則：不跟隨 symlink（遇到就跳過）；跳過以 `.` 開頭的名稱與 `node_modules`；Space 內最深 6 層；`_root` 只列根目錄那一層的檔案；單次回應最多 500 筆，超過時 `truncated: true`；這個 500 筆上限是套在「依 kind 篩選後」的結果上（不可因為某個空間檔案很多，就讓別的空間的影音檔被擠掉），另外單次請求最多走訪 20000 個目錄項目，超過就停止並標 `truncated: true`。
- 影音副檔名（kind `media`）：`png jpg jpeg gif webp svg mp3 wav m4a ogg mp4 mov webm mkv`（不分大小寫）；其餘為 `file`。

## 做法要點（已決定，不要改方案）

### 新檔 `src/server/muse/paths.ts`
```ts
export const spaceId = /^[A-Za-z0-9][A-Za-z0-9 ._-]{0,63}$/;
export async function resolveInside(root: string, ...segments: string[]): Promise<string>
```
`resolveInside`：任何 segment 為空、是絕對路徑、含 `\0` 或反斜線、或正規化後有 `..` 就丟錯；對 root 與結果都做 `realpath`，結果必須等於 root 或以 `root + sep` 開頭，否則丟 `Error('Path is outside the workspace.')`。

### 新檔 `src/server/muse/library.ts`
```ts
export type MuseSpace = { id: string; name: string; files: number; updatedAt: string | null };
export type MuseFile = {
  space: string; path: string; name: string; ext: string;
  size: number; kind: 'file' | 'media'; updatedAt: string;
};
export async function listSpaces(root: string): Promise<MuseSpace[]>
export async function listFiles(
  root: string, space: string | undefined, kind: 'files' | 'media' | 'all',
  options?: { limit?: number; match?: (file: MuseFile) => boolean },
): Promise<{ files: MuseFile[]; truncated: boolean }>
```
- `listSpaces`：第一筆固定是 `{ id: '_root', name: 'Home', ... }`，其後依 id 字母序；`files` 是該空間可列舉的檔案數（上限 500）；`updatedAt` 是其中最新的 mtime（ISO），沒有檔案為 null。
- `listFiles` 的處理順序固定（真實工作區裡有整份 repo，檔案數一開始就會超過上限，順序錯了最新的檔會被截掉）：**先走訪**（最多 20000 個目錄項目）→ **依 kind 與 `options.match` 篩選** → **依 `updatedAt` 新到舊、再依 path 排序** → **最後才取前 `options.limit`（預設 500，最大 500）筆**。被上限或走訪數截掉時 `truncated: true`。
- `listFiles`：`space` 為 undefined 代表所有空間（含 `_root`）；`path` 是相對該空間的 posix 路徑；`ext` 是小寫、不含點；依 `updatedAt` 新到舊、再依 path 排序。space 不存在時丟帶 `statusCode = 404` 的錯。

### 新檔 `src/server/muse/index.ts`
```ts
export type MuseDeps = { workspace: () => Promise<string | undefined> };
export function registerMuseRoutes(app: FastifyInstance, deps: MuseDeps): void
```
- `GET /api/muse/spaces` → `{ available: boolean, spaces: MuseSpace[] }`
- `GET /api/muse/library?space=<id>&kind=files|media`（`kind` 預設 `files`）→ `{ available: boolean, files: MuseFile[], truncated: boolean }`
- `deps.workspace()` 回 undefined 或該目錄不存在 → `available: false` 加空陣列，HTTP 200。
- 參數自己檢查，不合法回 **400** `{ error: string }`（`space` 不是 `_root` 且不符合 `spaceId`、`kind` 不是兩個值之一）；space 合法但不存在回 **404**。不要讓驗證錯誤變成 500。
- 這個檔之後會被 08–10 擴充，請把每組路由寫成檔內的小函式。

### 改 `src/server/composition.ts`（只准加 import 與一個呼叫）
在 `tasks.registerRoutes(app);` 之後加：
```ts
registerMuseRoutes(app, { workspace: museWorkspace });
```
`museWorkspace` 定義在同處：停用容器（`NOD_NO_CONTAINERS=1`）時回 undefined；否則查 `SELECT id FROM threads WHERE owner_id=$1 AND archived_at IS NULL`（用該處已有的 pool 與 ownerId），有結果回 `join(dataRoot, 'workspaces', id)`，沒有回 undefined。全域的擁有者金鑰檢查（`registerLocalAccess`）已涵蓋 `/api/*`，不需另外加驗證。

回歸測試：新增 `tests/muse-api.test.ts`（node:test；用 `Fastify()` 加 `registerLocalAccess` 加 `app.inject`，不需資料庫），至少涵蓋「沒帶金鑰回 401」「`..`、symlink、隱藏資料夾拿不到」。

## 不准做的事
- 不回傳主機絕對路徑；不列舉工作區以外的任何東西；不掛載或回傳 data root。
- 本工單沒有下載與寫入（08 的事）。
- `composition.ts` 改動不得超過 20 行。不改 `src/server/app.ts`、`db.ts`。
- 不加依賴。不寫程式碼註解與 JSDoc。不 commit、不 push。
