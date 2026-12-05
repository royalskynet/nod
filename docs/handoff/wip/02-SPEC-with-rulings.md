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

## 審查退回（第 1 輪，必須逐點處理）
1. **不通過：錯誤訊息可能洩漏憑證。** `src/providers/ladder-search/index.ts:31` 將 `JINA_API_KEY`、`TINYFISH_API_KEY` 傳入子行程；`:154`、`:159` 將 stderr 原文放進一般錯誤與 `LadderUnavailable`。CLI 若輸出這些環境值，前 200 字仍會直接洩漏，違反 `task/SPEC.md:47`。截斷不能取代遮蔽。
2. **需求未全部完成。** argv、環境白名單、URL 檢查、結果排序與逾時處理均有實作，但上述錯誤輸出缺少機密遮蔽，因此安全要求未完成（`src/providers/ladder-search/index.ts:137`、`:153`）。
3. **未改弱既有測試。** 完整 diff 僅新增三個檔案，沒有刪改既有測試或驗收（`task/review.diff:1`、`:13`、`:303`）。
4. **變更範圍符合。** 三個新增檔案均在允許範圍，diff 未包含接線或依賴變更（`task/scope.txt:1`、`task/review.diff:303`）。
5. **未見寫入真實憑證，但機密保護不足。** 新測試只確認機密未進入子行程環境，沒有涵蓋允許傳入的 API key 經 stderr 洩漏（`tests/host-web.test.ts:77`、`:87`）。本次僅靜態審查，未執行會寫檔的驗收。

REASON: stderr 未遮蔽就進入錯誤訊息，允許傳入子行程的 API key 可能外洩，未滿足工單安全要求。
VERDICT: REJECT
完成後寫 task/fix-round-1.md，逐點說明處理方式；不得刪弱既有測試。

## 審查退回（第 1 輪，必須逐點處理）
1. **目標實作成立。** 已新增 port 與 CLI provider，使用 argv 陣列啟動子行程，未見寫死驗收結果或特判測試輸入（`src/ports/web-research.ts:1`、`src/providers/ladder-search/index.ts:132`）。

2. **需求未全部完成。** 工單禁止錯誤訊息包含 query 以外的環境內容（`task/SPEC.md:47`），但遮蔽清單只有兩個 API key（`src/providers/ladder-search/index.ts:127`）。`HOME`、`TMPDIR`、憑證路徑等仍傳入子行程（`src/providers/ladder-search/index.ts:24`）；CLI 若將它們印到 stderr，內容會直接進入一般錯誤或 `LadderUnavailable`（`src/providers/ladder-search/index.ts:210`、`src/providers/ladder-search/index.ts:215`）。

3. **未見改弱既有測試。** 完整 diff 僅新增三個檔案，沒有刪改既有測試或驗收；另新增 API key 遮蔽測試（`task/review.diff:1`、`task/review.diff:13`、`task/review.diff:360`、`tests/host-web.test.ts:102`）。

4. **範圍符合。** 三個新增程式檔均在允許範圍；退回說明也已提供，未見接線或相依變更（`task/scope.txt:1`、`task/review.diff:360`、`task/fix-round-1.md:1`）。

5. **環境資訊外洩風險仍存在。** 新測試只驗證兩個 API key，沒有涵蓋其他環境值進入錯誤訊息；目前不能批准安全要求已完成（`tests/host-web.test.ts:113`、`src/providers/ladder-search/index.ts:127`）。

REASON: stderr 僅遮蔽兩個 API key，其他環境內容仍可能進入錯誤訊息，違反工單第 47 行。
VERDICT: REJECT
完成後寫 task/fix-round-1.md，逐點說明處理方式；不得刪弱既有測試。

## 審查退回（第 2 輪，必須逐點處理）
1. **目標實作成立。** 已新增 port 與 CLI provider，使用 argv 陣列啟動子行程，未見寫死驗收結果或特判測試輸入（`src/ports/web-research.ts:1`、`src/providers/ladder-search/index.ts:132`）。

2. **需求未全部完成。** 工單禁止錯誤訊息包含 query 以外的環境內容（`task/SPEC.md:47`），但遮蔽清單只有兩個 API key（`src/providers/ladder-search/index.ts:127`）。`HOME`、`TMPDIR`、憑證路徑等仍傳入子行程（`src/providers/ladder-search/index.ts:24`）；CLI 若將它們印到 stderr，內容會直接進入一般錯誤或 `LadderUnavailable`（`src/providers/ladder-search/index.ts:210`、`src/providers/ladder-search/index.ts:215`）。

3. **未見改弱既有測試。** 完整 diff 僅新增三個檔案，沒有刪改既有測試或驗收；另新增 API key 遮蔽測試（`task/review.diff:1`、`task/review.diff:13`、`task/review.diff:360`、`tests/host-web.test.ts:102`）。

4. **範圍符合。** 三個新增程式檔均在允許範圍；退回說明也已提供，未見接線或相依變更（`task/scope.txt:1`、`task/review.diff:360`、`task/fix-round-1.md:1`）。

5. **環境資訊外洩風險仍存在。** 新測試只驗證兩個 API key，沒有涵蓋其他環境值進入錯誤訊息；目前不能批准安全要求已完成（`tests/host-web.test.ts:113`、`src/providers/ladder-search/index.ts:127`）。

REASON: stderr 僅遮蔽兩個 API key，其他環境內容仍可能進入錯誤訊息，違反工單第 47 行。
VERDICT: REJECT
完成後寫 task/fix-round-2.md，逐點說明處理方式；不得刪弱既有測試。

## 審查退回（第 3 輪，必須逐點處理）
1. **目標成立。** 已新增 port 與 provider；以 `spawn` 加 argv 執行，未見寫死結果或特判驗收輸入（`src/ports/web-research.ts:1`、`src/providers/ladder-search/index.ts:68`）。

2. **需求未全部完成。** 同步啟動例外與非同步 `error` 事件都原樣回傳；當 command 位於 `HOME` 下且不存在時，Node 的 ENOENT 錯誤會帶出該路徑，仍違反環境內容不得進入錯誤訊息的要求。現有測試只覆蓋 CLI 成功啟動後的 stderr，缺少啟動失敗的遮蔽證據（`src/providers/ladder-search/index.ts:74`、`:117`、`tests/host-web.test.ts:102`、`task/SPEC.md:47`）。

3. **未見刪弱既有測試。** 完整 diff 僅新增三個檔案，沒有修改既有測試或驗收（`task/review.diff:1`、`:13`、`:292`）。

4. **檔案範圍符合，但違反錯誤處理規則。** stderr 全部丟棄，錯誤只剩 exit code 或固定 unavailable 訊息，服務的具體原因因此消失；repo 明定須保留具體原因並移除機密（`src/providers/ladder-search/index.ts:71`、`:143`、`:147`、`AGENTS.md:10`）。

5. **未見真實憑證或資料刪除操作；機密防護仍不足。** 測試使用 synthetic 值，但未處理第 2 項的原始啟動錯誤外洩路徑。本次僅靜態審查，未執行會寫檔的驗收（`tests/host-web.test.ts:120`、`src/providers/ladder-search/index.ts:117`）。

REASON: 啟動錯誤仍可能洩漏環境路徑，且直接丟棄 stderr 違反保留具體錯誤原因的規則。
VERDICT: REJECT
完成後寫 task/fix-round-3.md，逐點說明處理方式；不得刪弱既有測試。

## 裁決補充（主 session，優先於前述審查退回）
錯誤訊息處理定案：保留 stderr 前 200 字（不得整個丟棄），但先把「傳給子行程的環境變數中，值長度 ≥ 4 的每一個值」以及 HOME、TMPDIR、cwd、任何以 / 開頭的絕對路徑片段，全部替換成 `[redacted]`，再截 200 字。測試要涵蓋：假 CLI 在 stderr 印出 API key 值、HOME 路徑、絕對路徑時，錯誤訊息都不含這些字串，且仍含非敏感的原因文字。審查若再提新的外洩路徑，只接受「值會出現在 stderr 的 env/路徑」這一類，已處理即視為完成。

## 審查退回（第 4 輪，必須逐點處理）
1. 目標實作成立。新增 port 與 provider，以 `spawn` 搭配 argv 執行，未見寫死結果或特判驗收輸入（`task/review.diff:7`、`task/review.diff:123`）。

2. 需求未全部完成。裁決要求遮蔽 cwd 與任何絕對路徑，但實作只替換 command、環境值及其分段，沒有通用路徑遮蔽。例如 stderr 的 `failure opening /private/synthetic/report.txt`，若未命中既有清單，會原樣進入錯誤訊息（`task/SPEC.md:114`、`src/providers/ladder-search/index.ts:49`、`src/providers/ladder-search/index.ts:67`）。

3. 未見刪弱既有測試或驗收。完整 diff 僅新增三個檔案；但新增 stderr 測試未印出獨立的絕對路徑，缺少裁決明定的回歸覆蓋（`task/review.diff:1`、`task/review.diff:343`、`tests/host-web.test.ts:105`、`tests/host-web.test.ts:120`）。

4. 變更範圍符合。三個新增檔案均在允許範圍，未見接線或新增依賴（`task/scope.txt:1`、`task/review.diff:13`、`task/review.diff:343`）。

5. 未見真實憑證或資料刪除操作，但第 2 項仍會讓 stderr 路徑外洩。測試使用 synthetic 值；本次只讀審查，未執行會寫檔的驗收（`tests/host-web.test.ts:120`、`src/providers/ladder-search/index.ts:67`）。

REASON: 缺少 cwd 與任意絕對路徑的 stderr 遮蔽及回歸測試，未完成裁決要求。
VERDICT: REJECT
完成後寫 task/fix-round-4.md，逐點說明處理方式；不得刪弱既有測試。

## 裁決補充 2（封閉規則，取代前一則的「任何絕對路徑片段就地替換」）
錯誤訊息的 stderr 處理改成封閉規則：在 stderr 中找到第一個敏感命中處（①傳給子行程的環境變數值，長度 ≥ 4；②HOME、TMPDIR、cwd 字串；③任何以 `/` 開頭、後面接字元的路徑起點），從該處起整段截掉並換成 `[redacted]`，再取前 200 字。因此含空白的路徑也不會殘留目錄或檔名。保留命中點之前的非敏感原因文字（不得整個丟棄 stderr）。測試案例必須含：stderr 印 API key 值、HOME 路徑、含空白的絕對路徑（如 `/tmp/a b/c.txt`），錯誤訊息皆不含 `a b`、`c.txt`、key 值，且仍含命中點之前的原因文字。審查再提新外洩路徑時，只有「值會原樣出現在輸出」才算有效意見。

## 審查退回（第 5 輪，必須逐點處理）
1. 目標成立。已新增 port 與 provider，以 `spawn` 加 argv 執行，未見寫死結果或特判驗收輸入（`src/ports/web-research.ts:1`、`src/providers/ladder-search/index.ts:111`）。

2. **需求未完成。** 絕對路徑遮蔽遇到空白就停止。例如 stderr 的 `failure opening /private/synthetic folder/report.txt`，實際會變成 `failure opening [redacted] folder/report.txt`，仍留下私人目錄與檔名。這違反裁決要求完整遮蔽絕對路徑片段；目前測試只涵蓋不含空白的獨立路徑，缺少此情境的回歸證據（`src/providers/ladder-search/index.ts:72`、`tests/host-web.test.ts:108`、`task/SPEC.md:114`）。

3. 未見刪弱既有測試或驗收。完整 diff 僅新增三個檔案，並新增 stderr 與啟動錯誤遮蔽測試（`task/review.diff:1`、`tests/host-web.test.ts:102`、`tests/host-web.test.ts:176`）。

4. 變更範圍符合。三個新增檔案均在工單允許範圍；未見接線、相依或既有檔案變更（`task/review.diff:1`、`task/review.diff:13`、`task/scope.txt:1`）。

5. 未見真實憑證或資料刪除操作，但第 2 項仍存在 stderr 路徑資訊外洩。測試使用 synthetic 值；本次僅做只讀審查與不寫檔的遮蔽重現（`tests/host-web.test.ts:120`、`src/providers/ladder-search/index.ts:72`）。

REASON: 含空白的絕對路徑只被部分遮蔽，仍會洩漏目錄與檔名，未完成工單安全要求。
VERDICT: REJECT
完成後寫 task/fix-round-5.md，逐點說明處理方式；不得刪弱既有測試。

## 審查退回（第 5 輪，必須逐點處理）
1. 目標成立。已新增 port 與 provider，以 `spawn` 加 argv 執行，未見寫死結果或特判驗收輸入（`src/ports/web-research.ts:1`、`src/providers/ladder-search/index.ts:111`）。

2. **需求未完成。** 絕對路徑遮蔽遇到空白就停止。例如 stderr 的 `failure opening /private/synthetic folder/report.txt`，實際會變成 `failure opening [redacted] folder/report.txt`，仍留下私人目錄與檔名。這違反裁決要求完整遮蔽絕對路徑片段；目前測試只涵蓋不含空白的獨立路徑，缺少此情境的回歸證據（`src/providers/ladder-search/index.ts:72`、`tests/host-web.test.ts:108`、`task/SPEC.md:114`）。

3. 未見刪弱既有測試或驗收。完整 diff 僅新增三個檔案，並新增 stderr 與啟動錯誤遮蔽測試（`task/review.diff:1`、`tests/host-web.test.ts:102`、`tests/host-web.test.ts:176`）。

4. 變更範圍符合。三個新增檔案均在工單允許範圍；未見接線、相依或既有檔案變更（`task/review.diff:1`、`task/review.diff:13`、`task/scope.txt:1`）。

5. 未見真實憑證或資料刪除操作，但第 2 項仍存在 stderr 路徑資訊外洩。測試使用 synthetic 值；本次僅做只讀審查與不寫檔的遮蔽重現（`tests/host-web.test.ts:120`、`src/providers/ladder-search/index.ts:72`）。

REASON: 含空白的絕對路徑只被部分遮蔽，仍會洩漏目錄與檔名，未完成工單安全要求。
VERDICT: REJECT
必須實際修改 scope 內檔案以處理意見（驗收會比對內容雜湊）；不得刪弱既有測試；不要建立 task/ 底下的新檔。

## 審查退回（第 6 輪，必須逐點處理）
1. 目標成立：已新增 port 與 provider，以 argv 呼叫 CLI，未見寫死結果或特判驗收輸入（`src/ports/web-research.ts:1`、`src/providers/ladder-search/index.ts:128`）。

2. 需求未全部完成：路徑偵測要求 `/` 後必須是非空白字元，會漏掉合法絕對路徑 `/ private/a b/c.txt`。不寫檔重現確認，`failure opening / private/a b/c.txt trailing` 完整保留，違反第一個敏感命中後截斷的封閉規則（`src/providers/ladder-search/index.ts:70`、`task/SPEC.md:132`）。

3. 未見刪弱既有測試或驗收。完整 diff 僅新增三個檔案；但路徑測試未涵蓋第 2 項情境（`task/review.diff:1`、`task/review.diff:13`、`task/review.diff:362`、`tests/host-web.test.ts:116`）。

4. 範圍符合：新增檔案均在允許範圍，未見接線或相依變更（`task/scope.txt:1`、`task/review.diff:13`、`task/review.diff:362`）。

5. 未見真實憑證或資料刪除操作；但第 2 項會讓 stderr 的私人路徑原樣進入錯誤訊息，安全要求未完成（`src/providers/ladder-search/index.ts:70`、`src/providers/ladder-search/index.ts:84`）。

REASON: 已確認合法絕對路徑仍可原樣出現在錯誤訊息，未完整實作工單的封閉遮蔽規則。
VERDICT: REJECT
必須實際修改 scope 內檔案以處理意見（驗收會比對內容雜湊）；不得刪弱既有測試；不要建立 task/ 底下的新檔。
