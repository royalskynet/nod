# 12 web-data-hook：Muse 各頁共用的資料載入函式

## 目標
新增 `src/web/muse/data.ts`，提供 Muse 所有頁面共用的 API 呼叫函式與 React hook。本工單不改任何頁面。

## 做法要點（已決定，不要改方案）
```ts
export type MuseLoad = <T>(path: string, options?: RequestInit) => Promise<T>;
export function museRequest(
  send: (path: string, options?: RequestInit) => Promise<Response>,
): MuseLoad
export const museLoad: MuseLoad
export function useMuseData<T>(path: string | null, load?: MuseLoad): {
  data: T | undefined; error: string | undefined; loading: boolean; refresh: () => void;
}
```
- `museRequest(send)` 回傳的函式：呼叫 `send(path, options)`；狀態 204 回 `undefined`；非 2xx 丟 `Error`，訊息優先用回應 JSON 的 `error` 欄位（字串），回應不是 JSON 或沒有該欄位時用 `Request failed (<status>)`；其餘回 `response.json()`。
- `museLoad = museRequest(apiResponse)`，`apiResponse` 來自 `src/web/lib/api.ts`（它會帶上擁有者 cookie）。
- `useMuseData(path, load = museLoad)`：
  - `path` 為 null：不載入，`loading: false`、`data: undefined`、`error: undefined`。
  - 掛載、`path` 改變、`load` 改變或呼叫 `refresh()` 時重新載入；載入期間 `loading: true`。重新載入期間保留上一次的 `data`（畫面不閃空）；`path` 改變時清掉舊 `data`。
  - 元件卸載或 path 改變後，舊請求的結果不可寫回 state。
  - `load` 同步丟錯或回傳 rejected promise，都轉成 `error` 字串（`Error` 取 `message`，其他取 `String(value)`），不可讓元件崩潰，也不可留下未處理的 rejection。成功後 `error` 清為 undefined。

## 不准做的事
- 不改 `src/web/lib/*`、`src/web/app.tsx`、任何頁面元件與既有測試檔。
- 不引入資料抓取函式庫。不加依賴。不寫程式碼註解與 JSDoc。不 commit、不 push。
