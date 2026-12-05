# Nod Muse v2 交接文件（給空白模型接手）

日期：2026-12-05（台灣時間）。本文件自足：只看這個目錄與 repo 就能接手，不需要先前對話。
範圍：在 `royalskynet/nod`（n8n-io/nod 的 fork，基底 `4cbe9066`）上，把 Muse 風格 UI 的各分頁接上真資料，並把 ladder-search 設為預設搜尋、接上 claude-mem。
狀態：**使用者 12-05 下令暫停。** 22 張工單只有 02 與 01 進了審查迴圈，兩張都未通過審查、未提交；其餘 20 張未開始。

## 1. 目標與使用者的硬性要求
- 使用者主要用**手機**。成品以手機版為準：桌面網頁也套手機版面（置中、約 430px 欄），預設變體是 `app`（浮動膠囊底部分頁列、5 個分頁：聊天、動態消息、構想、目標、資料庫；頂部列＝漢堡＋頭像與名稱＋依頁面的右上按鈕）。`web` 變體（6 項、含「更多」面板）保留為切換。細節見 `design-v2/DESIGN.md` 第 5A 節。
- Feed／Ideas／Goals／Library／Search／Spaces 都要跑真資料；ladder-search 當預設 web 搜尋能力；claude-mem 以唯讀 loopback client 接入。
- 隱私決定（使用者已同意依建議）：`NOD_CLAUDE_MEM_AGENT` **預設關**。開啟會把記憶片段送到模型供應商，必須由使用者另外決定。
- 不推 PR 合併、不重啟線上 server，除非使用者明確要求。使用者的手機截圖含個資，**不得**入 repo。

## 2. 設計與工單（正本）
- `design-v2/DESIGN.md`：完整設計。第 8 節有順序與並行線，第 9 節列 13 項「未驗證」。
- `design-v2/tasks/NN-*/{SPEC.md,scope.txt,verify.sh}`：22 張工單。每張的 `verify.sh` 是機械驗收，**動工前必須失敗**（已逐張驗過）。不得改弱 `verify.sh`；若認為探針本身有誤，停下並回報。
- `design-v2/lib/`：驗收共用函式（`common.sh`）與量測腳本。`design-v2/e2e.sh`：對真 server 的端對端驗收。
- 路徑慣例：`verify.sh` 從 `${DESIGN_V2:-docs/handoff/design-v2}` 載入 lib，cwd 必須是 repo 根目錄。所以開發分支要從 `handoff/muse-v2` 切出（才有 `docs/handoff/`），或設 `DESIGN_V2` 指向本目錄的 `design-v2`。

### 順序
- 後端線（建議 worktree：`nod-be`）：02 → 03 → 04 → 05 → 06 → 07 → 08 → 09 → 10 → 11。
- 前端線（worktree：`nod-fe`）：01 → 20 → 21 → 12 → 13 → 22 → 14 → 15 → 16 → 17 → 18 → 19（19 文件最後）。
- 兩線互不依賴，可平行；同一 worktree 內的工單必須串行。

### 目前進度
| 工單 | 狀態 | 備註 |
|---|---|---|
| 02-ladder-provider | 實作存在，**第一審一再 REJECT**，未提交 | patch：`wip/02-ladder-provider.patch`；最後審查：`wip/02-last-review.md`；含裁決的 SPEC：`wip/02-SPEC-with-rulings.md` |
| 01-muse-menu | 實作存在，**第一審 REJECT**，未提交 | patch：`wip/01-muse-menu.patch`；`wip/01-last-review.md`；`wip/01-SPEC-with-rulings.md` |
| 03–22 | 未開始 | |

套用 WIP：在乾淨分支 `git apply docs/handoff/wip/02-ladder-provider.patch`（後端）或 `01-muse-menu.patch`（前端），再依下節驗收。patch 不含 `task/` 暫存區。

## 3. 每張工單的做法（機械驗收迴圈）
1. 暫存：把 `design-v2/tasks/NN-*/{SPEC.md,scope.txt,verify.sh}` 複製到 repo 根的 `task/`（`rm -rf task && mkdir task`，`chmod +x task/verify.sh`）。`driver/stage-task.sh <NN-name> <worktree>` 做同一件事（內含本機路徑，需自行改）。
2. 確認 `bash task/verify.sh` **現在失敗**（若已通過＝工單無效或已完成，停下檢查）。
3. 只改 `scope.txt` 列出的檔案，實作到 `bash task/verify.sh` 回 0。
4. 獨立重跑 `verify.sh`，再請另一個模型／審查者做第一審（對照 SPEC 與 diff）。通過才提交（本機提交，不推）。
5. 一張一提交，再開下一張。`driver/drive2.sh` 是原本的自動驅動腳本（Devin＋dcq 專用，僅供參考其流程：暫存→動工前必失敗→派工→獨立驗收→審查→提交；審查退回時把 `review.md` 併入 SPEC，最多 8 輪）。

### 本專案實測踩過的坑
- 驗收腳本不得改弱；`scope.txt` 只能是 repo 內相對路徑，**不可含 `task/`**（dcq 會拒絕入列，或判 `scope=over`）。
- 審查者會一輪一輪換理由（02：先要求遮蔽 stderr，後又說不能整個丟棄 stderr，再挑含空白路徑）。解法是主導者在 SPEC 加「裁決補充」把規格定死：02 的封閉規則＝stderr 遇到第一個敏感命中（傳給子行程的環境變數值長度 ≥ 4、`HOME`、`TMPDIR`、cwd、`/` 開頭的路徑起點）就從該處截掉換成 `[redacted]`，再取前 200 字，保留命中點之前的原因文字。01 的規則＝More 面板與遮罩的 z-index 低於分頁列、底緣停在分頁列上緣，不得停用或覆蓋其他分頁，且要能用鍵盤操作分頁列。
- 既有測試 `tests/muse-shell.test.ts` 寫死「分頁列 6 項含 menu」。預設改 app 後必須改：預設預期 5 項，另加 `?variant=web` 預期 6 項（工單 21 已授權，驗收限制刪除不超過 3 行，且不得動另兩個 muse 測試）。
- Goals 的「追蹤／目標」兩組在後端資料上沒有對應（只有 `done`），本期分「未完成／已完成」；要照真 Muse 分組需動 09 的資料模型。
- 21、22 的版面探針容許範圍（置中誤差 24px、分頁列離底 4–60px 等）是依截圖估的，可能偏緊或偏鬆。
- Nod 原本元件（聊天、輸入框、設定）在 430px 欄位內會不會擠壞，沒人逐一檢查；備案是用 430px iframe 載入同一站（DESIGN 5A.2）。
- 逾時（dcq `rc=124`）不等於失敗：先獨立跑 `verify.sh` 看實際結果。

## 4. 環境與執行
- 需求：Node 24 或 26、pnpm。型別／風格檢查與測試沿用 repo 既有指令（見根目錄 `AGENTS.md`、`package.json`）。
- 線上版本機執行（無容器模式）用 `scripts/no-containers`（內建 embedded postgres）。要啟用容器瀏覽器／工作區：`compose.yaml`（服務 browser、workspace、postgres），且 server 的 `NOD_DATA_ROOT` **必須等於** compose 掛進 workspace 容器的主機目錄（`${NOD_DATA_ROOT}/workspaces:/workspace`），否則工作區指令會回「supervisor sent an invalid response」。
- 非 production 時前端由 vite middleware 提供，經自訂網域存取會被 `server.allowedHosts` 擋 403；用環境變數 `__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS=<host>` 解，不必改程式。
- 對外存取需 `NOD_PUBLIC_URL`（主機要相符）、HTTPS（localhost 除外）、`NOD_AUTH_TOKEN`。Muse UI 以 `?muse=1` 開啟（localStorage `nod.muse`）。
- 從 tailnet 發布（`tailscale serve`）時，本機連自己的 ts.net 名稱會失敗（hairpin），驗證要從 tailnet 其他機器做。
- 新增的環境變數（見 DESIGN 第 3、4 節）：`NOD_LADDER_SEARCH`（ladder 進入點的絕對路徑）、`NOD_CLAUDE_MEM_AGENT`（預設關）等。

## 5. 接手後的收尾（需使用者同意才做）
1. 兩線全部通過並提交 → 推分支、對 `royalskynet/nod` 開 PR → 合併。
2. 重啟線上 server → 跑 `design-v2/e2e.sh`，印出每個分頁 PASS 與 `/api/health` 200。
3. 向使用者回報 DESIGN 第 9 節與本文件第 3 節仍未驗證的項目。
4. 詢問是否開啟 `NOD_CLAUDE_MEM_AGENT`。

## 6. 本目錄內容
- `design-v2/`：設計、22 張工單、驗收函式、e2e。
- `wip/`：01、02 的未通過審查實作 patch、最後審查意見、含裁決的 SPEC。
- `driver/`：自動驅動腳本與暫存腳本（參考用，含本機路徑）。
- `ACCEPT-v1-muse-clone.md`：第一階段（Muse 復刻 A1–A10）驗收標準，已完成並合併，僅供背景。
