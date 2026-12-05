# 02 ladder-provider：把主機上的 ladder-search CLI 包成 provider

## 目標
新增 port `WebResearch` 與 provider `createLadderSearch`，在 Nod server 行程內安全地呼叫 ladder-search CLI（主機上的 Python 程式），本工單不接線。

## 做法要點（已決定，不要改方案）
新增兩個檔，不改任何既有檔：

### `src/ports/web-research.ts`
```ts
export type WebHit = { title: string; url: string };
export type WebPage = { url: string; status: string; rung: string; title: string; body: string };
export interface WebResearch {
  search(query: string, max?: number, signal?: AbortSignal): Promise<WebHit[]>;
  read(urls: string[], signal?: AbortSignal): Promise<WebPage[]>;
}
```

### `src/providers/ladder-search/index.ts`
```ts
export class LadderUnavailable extends Error {}
export function createLadderSearch(options: {
  command: string;
  args?: string[];
  timeoutMs?: number;      // 預設 90_000
  maxChars?: number;       // 預設 12_000（每頁內文上限，傳給 CLI 的 --max-chars）
  maxUrls?: number;        // 預設 5
  localBrowser?: boolean;  // 預設 false
  resolve?: (url: string) => Promise<unknown>; // 預設用 ../agent-browser/network.ts 的 publicUrl
}): WebResearch
```
規則：
1. 一律用 `node:child_process` 的 `execFile`／`spawn` 加 argv 陣列，**不可經 shell**；stdout 上限 2 MB。
2. 子行程環境變數是白名單：只從 `process.env` 帶 `PATH HOME LANG LC_ALL TMPDIR SSL_CERT_FILE REQUESTS_CA_BUNDLE JINA_API_KEY TINYFISH_API_KEY`，再固定加 `LADDER_NO_CDP=1`；`localBrowser` 不是 true 時再加 `CAMOFOX_URL=http://127.0.0.1:9`（讓本機瀏覽器階不可用，只走遠端階）。其他變數（含 `NOD_AUTH_TOKEN`、`DATABASE_URL`）不可傳入。
3. `search(query, max = 5)`：
   - query 先把控制字元（`\u0000-\u001f`、`\u007f`）換成空白、連續空白壓成一個、trim、截到 300 字；結果為空就 reject，且不啟動子行程。
   - `max` 夾在 1–10。
   - argv 固定為 `[...args, 'search', '--max', String(max), query]`（query 是單一 argv 元素）。
   - exit 0：stdout 每行 `TITLE<TAB>URL`，只收 `http://`／`https://` 開頭的 URL。exit 2：回 `[]`。exit 3：丟 `LadderUnavailable`。其他 exit code：丟一般 `Error`，訊息含 exit code，不含 stdout 內文。
4. `read(urls)`：回傳陣列與輸入**同序同長**。
   - 逐一檢查：`URL.canParse`、protocol 只能 `http:`／`https:`、不得有 username／password、再 `await resolve(url)`（reject 視為不通過）。不通過的列為 `{ url, status: 'REJECTED', rung: '-', title: '', body: <原因> }`。
   - 通過者超過 `maxUrls` 的部分同樣列為 `REJECTED`（原因 `Too many URLs`）。
   - 沒有任何通過者時不啟動子行程。
   - argv 固定為 `[...args, 'read', '--max-chars', String(maxChars), ...通過的 URL]`。
   - stdout 每行 `URL<TAB>STATUS<TAB>RUNG<TAB>TITLE<TAB>BODY`（最多切 5 欄）。exit 0／2／5 都照常解析；exit 3 丟 `LadderUnavailable`。CLI 沒回的 URL 列為 `{ status: 'ERR', rung: '-', body: 'no result' }`。
5. 逾時：超過 `timeoutMs` 以 `SIGKILL` 結束子行程並 reject（訊息 `ladder-search timed out`）。`signal` 中止時同樣結束子行程。
6. 錯誤訊息不得包含 query 以外的環境內容（不要把 env 或 stderr 全文塞進錯誤；stderr 最多取前 200 字）。

回歸測試：新增 `tests/host-web.test.ts`（node:test），至少涵蓋「私有位址與 `@檔案` 參數不會到達子行程」「子行程環境不含伺服器機密變數」兩項，用測試內自建的假 CLI（暫存目錄內的 shell script），不得連網。

## 不准做的事
- 不改既有檔；不接進 composition／pi（那是 03 的事）。
- 不呼叫真的 ladder.py、不連網、不加依賴。
- 不寫程式碼註解與 JSDoc。不 commit、不 push。
- 上面介面裡的 `//` 說明只是給你看的，實作檔內不可出現註解。
