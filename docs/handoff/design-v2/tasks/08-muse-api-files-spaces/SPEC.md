# 08 muse-api-files-spaces：檔案下載與建立空間

## 目標
`GET /api/muse/library/file` 下載工作區裡的單一檔案；`POST /api/muse/spaces` 建立新空間（在工作區根目錄建一個資料夾）。

## 前置
工單 07 已完成（`src/server/muse/{index,library,paths}.ts` 存在）。

## 做法要點（已決定，不要改方案）
全部加在 `src/server/muse/` 內，可新增 `src/server/muse/files.ts`；路由在 `registerMuseRoutes` 內註冊，`MuseDeps` 不變。

### `GET /api/muse/library/file?space=<id>&path=<相對路徑>`
- `space` 規則同 07。`path` 以 `/` 切段，每一段都必須：非空、不以 `.` 開頭、不是 `node_modules`、不含反斜線與 `\0`。不合規則回 **400**。
- 用 `resolveInside` 取得實體路徑（`_root` 時 path 只能有一段）。路徑上任何一段是 symlink（用 `lstat` 逐段檢查）、目標不存在、或不是一般檔案 → **404**。
- 檔案超過 100 MB → **413**。
- 成功回 200，以串流送出，header 固定：
  - `content-type: application/octet-stream`（不論副檔名，一律不讓瀏覽器直接渲染）
  - `content-disposition: attachment; filename*=UTF-8''<encodeURIComponent(檔名)>`
  - `x-content-type-options: nosniff`
  - `content-length`

### `POST /api/muse/spaces`，body `{ "name": string }`
- `name` 必須符合 `spaceId`，且不是 `_root`、`node_modules`；否則 **400**。
- 工作區不可用（`deps.workspace()` 回 undefined 或目錄不存在）→ **503** `{ error: 'Workspace is unavailable.' }`。
- 已存在同名項目 → **409**。
- 用非遞迴 `mkdir` 建立，成功回 **201** `{ space: { id, name, files: 0, updatedAt: null } }`（id 與 name 都是資料夾名）。

所有錯誤回 `{ error: string }`，訊息不含主機絕對路徑。

回歸測試：把「下載路徑穿越與 symlink 被拒」「下載一律是 attachment＋octet-stream」加進 `tests/muse-api.test.ts`。

## 不准做的事
- 不做刪除、改名、上傳、覆寫（不可逆操作不在本期範圍）。
- 不改 `src/server/composition.ts`、`app.ts`。
- 不加依賴。不寫程式碼註解與 JSDoc。不 commit、不 push。
