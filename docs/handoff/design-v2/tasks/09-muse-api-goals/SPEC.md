# 09 muse-api-goals：Goals 的檔案式儲存與 API

## 目標
Goals 存成工作區裡的 JSON 檔（`<工作區>/muse/goals.json`），提供讀寫 API。擁有者從介面增修；Agent 在容器內用它原本的檔案工具也能讀寫同一份檔（容器內路徑 `/workspace/<threadId>/muse/`），所以伺服器讀檔時必須把內容當不可信資料驗證。

## 前置
工單 07 已完成。

## 資料模型（已決定）
```ts
type MuseGoal = { id: string; title: string; detail: string; done: boolean; createdAt: string; updatedAt: string };
type MuseIdea = { id: string; title: string; detail: string; group: string; createdAt: string; updatedAt: string };
```
檔案格式：`{ "version": 1, "items": [...] }`，UTF-8，2 空白縮排，結尾換行。

## 做法要點（已決定，不要改方案）
新增 `src/server/muse/lists.ts`，寫成可重用的「JSON 清單檔儲存」（下一張工單 10 的 Ideas 會用同一套，只是項目欄位不同），路由在 `registerMuseRoutes` 內註冊，`MuseDeps` 不變。

### 讀檔（寬鬆）
- 檔案不存在 → 空清單，`invalid: false`。
- 檔案超過 256 KB、不是合法 JSON、或頂層不是 `{ items: 陣列 }` → 空清單，`invalid: true`。
- 逐筆檢查，不合格的**丟掉該筆**（不讓整份失敗）：`id` 為 1–64 字的字串且不重複；`title` trim 後 1–200 字；`detail` 不是字串時當 `''`，超過 2000 字截斷；`done` 不是 boolean 時當 false；idea 的 `group`（分組標題，例：Productivity）不是字串時當 `''`，trim 後超過 60 字截斷；`createdAt`／`updatedAt` 不是可解析日期時用檔案 mtime。最多取前 200 筆。
- `muse` 資料夾或檔案本身是 symlink → 視為 `invalid: true`、空清單，且不讀取。

### 寫檔
- `invalid: true` 時所有寫入回 **409** `{ error: 'muse/<檔名> is not valid. Fix or remove it first.' }`，不可覆寫使用者或 Agent 寫壞的檔。
- 寫入＝讀出目前合格項目 → 修改 → 寫到同目錄暫存檔 → `rename` 覆蓋（原子寫入）；`muse` 資料夾不存在就建立。同一行程內對同一檔的寫入要排隊（一個簡單的 promise 鏈即可）。
- 已有 200 筆時新增回 **409**。

### 路由
- `GET /api/muse/goals` → `{ available, invalid, goals: MuseGoal[] }`（依 `createdAt` 舊到新；時間相同時維持檔案內順序）
- `POST /api/muse/goals` body `{ title, detail? }` → **201** `{ goal }`（id 用 `randomUUID()`，`done: false`）
- `PATCH /api/muse/goals/:id` body `{ title?, detail?, done? }`（至少一個欄位）→ 200 `{ goal }`；找不到 **404**
- `DELETE /api/muse/goals/:id` → **204**；找不到 **404**
- body 欄位型別或長度不對（title 空白、超過 200 字、detail 超過 2000 字、多餘或錯誤型別）→ **400**。
- 工作區不可用：GET 回 `{ available: false, invalid: false, goals: [] }`；寫入回 **503**。

本工單只做 Goals 的路由；`MuseIdea` 型別與 ideas 路由留給工單 10。

回歸測試：把「檔案壞掉時拒絕寫入、不覆寫」「symlink 不讀」加進 `tests/muse-api.test.ts`。

## 不准做的事
- 不新增資料表、不改 `src/server/db.ts`、`composition.ts`、`app.ts`。
- 不把 goals／ideas 內容寫進 log 或 analytics。
- 不加依賴（zod 已在依賴內，可用）。不寫程式碼註解與 JSDoc。不 commit、不 push。
