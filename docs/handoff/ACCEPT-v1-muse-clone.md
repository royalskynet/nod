# 復刻 Muse 驗收標準（顧問條件固定版，開跑後不改）

機器項（A1–A10）全部要印出 PASS 與證據，才算 done。全程不需要使用者介入。

- A1 nod 階段 1：`bash task/verify.sh` 連跑兩次 exit 0；`test-owned.sh` 與 `test-deadline.sh` 各自 exit 0；事後無殘留 postgres／server 行程。
- A2 W1 骨架：該 worktree 的 `bash task/verify.sh` exit 0；dcq 日誌印出 `model=devin/swe-2-1-high`。
- A3 W2 每張單（2a–2g）：各自 worktree 的 verify exit 0；入列前已記錄「基底上 verify 失敗（rc≠0）」。
- A4 合併分支 `feat/muse-all`：`pnpm run typecheck`、`pnpm exec oxlint`、`node scripts/check-architecture.mjs`、`pnpm exec tsx --test tests/*.test.ts` 全 exit 0；測試案數 ≥ 基底案數（兩個數字都印出）。
- A5 契約覆蓋：`contract.md` 每個區塊標 A換皮／B膠水／C沒後端；腳本印出「A、B 區塊的 testid 在原始碼出現 N/N」「C 區塊空狀態 testid 出現 M/M」，兩個都要滿。
- A6 真 server：`NOD_NO_CONTAINERS=1` 加 Muse 開關啟動，`/api/health` 200；用本機 headless Chrome（wa-chrome，免 docker）在 390 與 1440 兩個寬度對每條路由（chat、feed、ideas、goals、library、settings）截圖，`ls -la` 印出全部 PNG 且非空；以 DOM 量測印出：1440 時導航寬 72、面板寬 370；390 時底部 tab bar 可見、左導航隱藏。
- A7 手機：只斷言 OpenBot 實際觀察到的項目（底部 tab bar 六個圖示、單欄、左導航隱藏）；未觀察的手機畫面不寫成斷言。
- A8 無 Meta 素材：`git diff --stat main..feat/muse-all` 沒有新增圖片、字型檔；`muse-re` 的檔案沒有進 nod fork。
- A9 依賴：`package.json`、`pnpm-lock.yaml` 沒有改動，或改動已逐項說明並取得使用者同意。
- A10 視覺相似度（機器判，參照只來自 `muse-re/out/ui-observation/` 的 7 張圖與觀察報告，三層都過才 PASS）：
  - A10a 幾何：每張參照圖對應的畫面，用真的 headless Chrome 量各區塊 `getBoundingClientRect`。固定寬（72／370／200／250）誤差 ±2px，彈性欄 ±1% 視窗寬。印出「畫面 N/N、區塊 M/M」。視窗寬度照參照圖實際尺寸（先用 `sips -g pixelWidth` 查，注意 2x），不假設 1440。
  - A10b 色彩：背景、導航、面板、主文字四個表面（卡片與強調色的參照值抽不出來，已在 ref.json 標參照不可得），computed style 對比參照圖未遮罩處的取樣中位數，每通道差 ≤12。
  - A10c 結構：觀察報告證據表中信心「高」的每一列各對一條 DOM 斷言，印 N/N，列數以檔案為準。提到 Meta 專屬項目的列只驗槽位，不驗文案。
  - 沒有參照圖的畫面（Ideas、手機的 Chat／Feed／Goals）只進 A10c。
  - 參照值凍結在 `ref.json`（腳本由 PNG 與報告產生，放在 plans，不進任何 nod worktree），sha256 記進 state.json。門檻量之前定死，沒過就修成品，不調門檻。抽不出的參照值在量之前標「參照不可得」。
  - PASS 的意思是「版面、色盤、結構與擷取的參照相符」，回報不寫成「看起來一樣」。
  - 不用整張像素或 SSIM 比對（參照圖有遮罩且內容不同，會推向複製素材，與 A8 衝突）；不用 LLM 看圖當閘（fix 12512），最多當附註。
- A6 補充：預覽頁（`src/web/muse/preview/`，自帶 vite 設定，不加依賴）把所有 `muse-*` testid 的 rect 與背景色寫進一個 JSON 節點，用 Chrome `--headless --window-size --dump-dom --screenshot` 取值。真 server 的截圖要先確認全新資料庫開起來是聊天頁而不是 onboarding。

範圍外（只驗空狀態，不驗功能）：Goals 資料模型、side chats 多 thread、Library 持久分類、Status 聚合頁、分享、錢包與付款、邀請與等候名單。

修訂紀錄：2026-12-04 依使用者指示，A10 由「交使用者看」改為顧問提出的機器判標準，重新凍結。
修訂紀錄：2026-12-04 A10b 由六個表面縮為四個，原因見 ref.json 的 unavailable_reason；ref.json 凍結 sha256=0d3130101119d06ac202f3c9c6223eb7caec43f8912873172d6d7412d868cbd9
