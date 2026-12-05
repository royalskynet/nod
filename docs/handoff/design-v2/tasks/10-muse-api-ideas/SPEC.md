# 10 muse-api-ideas：Ideas 的檔案式儲存與 API

## 目標
Ideas 存成 `<工作區>/muse/ideas.json`，提供讀、增、刪 API，重用工單 09 的清單檔儲存。

## 前置
工單 09 已完成（`src/server/muse/lists.ts` 已有 goals 用的清單檔儲存：寬鬆讀檔、原子寫入、無效檔拒寫、symlink 不讀、200 筆上限）。

## 資料模型（已決定）
```ts
type MuseIdea = { id: string; title: string; detail: string; group: string; createdAt: string; updatedAt: string };
```
檔案格式同 goals：`{ "version": 1, "items": [...] }`。

## 做法要點（已決定，不要改方案）
- 把 09 的儲存邏輯參數化後重用（檔名與逐筆驗證函式不同），不要複製一份。讀檔的寬鬆規則、寫檔規則、無效檔與 symlink 的處理全部與 goals 相同，錯誤訊息裡的檔名換成 `muse/ideas.json`。
- 逐筆檢查與 goals 相同，差別：沒有 `done`；多一個 `group`（分組標題，例：Productivity），不是字串時當 `''`，trim 後超過 60 字截斷。
- 路由：
  - `GET /api/muse/ideas` → `{ available, invalid, ideas: MuseIdea[] }`
  - `POST /api/muse/ideas` body `{ title, detail?, group? }` → **201** `{ idea }`（`group` 選填，trim 後 0–60 字，預設 `''`；超過 60 字回 **400**）
  - `DELETE /api/muse/ideas/:id` → **204**；找不到 **404**
  - 沒有 PATCH。
  - body 驗證、工作區不可用時的行為與 goals 相同（GET 回 `{ available: false, invalid: false, ideas: [] }`，寫入 **503**）。
- 09 的 goals 路由行為不可改變。

回歸測試：把「Agent 寫入的 ideas.json 逐筆過濾」加進 `tests/muse-api.test.ts`。

## 不准做的事
- 不新增資料表、不改 `src/server/db.ts`、`composition.ts`、`app.ts`。
- 不把 goals／ideas 內容寫進 log 或 analytics。
- 不加依賴（zod 已在依賴內，可用）。不寫程式碼註解與 JSDoc。不 commit、不 push。
