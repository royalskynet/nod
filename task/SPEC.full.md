# 目標

在 nod（工作目錄，branch feat/nodocker）加入 `NOD_NO_CONTAINERS=1` 開關，讓 nod server 在沒有 docker 的機器上開機，health 端點回 200。

# 做法要點（決定已定，不要另選方案）

1. `src/server/composition.ts`：`NOD_NO_CONTAINERS=1` 時不呼叫 `createDockerWorkspace`、不呼叫 `createContainerBrowserComputer`（`adapters.workspace`、`adapters.computer` 為 undefined 或既有的「不可用」形態，先讀 `src/ports/computer.ts` 與型別，選型別允許的最小形態）。沒設時行為與現在完全一致。
2. 開機路徑上凡是會 spawn `docker` 的地方（先 `grep -rn docker src/server src/providers/process.ts`）都要在此開關下跳過，包含 `src/server/index.ts` 與 `src/server/computer-use.ts` 的啟動檢查。
3. 資料庫：用 npm `embedded-postgres`，**裝在 `scripts/no-containers/`（獨立 package.json，不進 nod 根目錄的 package.json 與 lockfile；node_modules 與 data 目錄不要提交，在該目錄加 .gitignore）**。寫 `scripts/no-containers/pg.mjs`：在 `scripts/no-containers/data` 啟動 Postgres 於 127.0.0.1:54329，建 db `nod`，印出 DATABASE_URL。寫 `scripts/no-containers/boot-check.sh`：啟動 pg → 以 `NOD_NO_CONTAINERS=1 DATABASE_URL=… ` 啟動 nod server（先讀 `scripts/start.mjs`、`docs/src/content/docs/deploy/configuration.md` 找必要環境變數與 health 端點）→ 輪詢 health 最多 90 秒 → 回 200 則 exit 0，否則 exit 1；結束時用 `kill` 關掉自己啟動的行程（不准 `rm`）。
4. 新增 `tests/no-containers.test.ts`：synthetic 測試，證明設了開關時組裝出的 adapters 沒有 docker workspace／container browser，沒設時兩者都在。
5. 在 `docs/src/content/docs/deploy/` 新增一頁 `no-containers.md`，寫開關用途、限制（沒有 workspace 沙箱、瀏覽器不可用）與啟動方式。

# 不准做的事

- 禁用 `docker`、`rm`（含 `rm -rf`、`git clean`、`git worktree remove`）。清檔案用不到；真的要換資料目錄就換新路徑。
- 不 push、不改 git remote、不做任何登入或 OAuth、不碰憑證與 `.env` 真值。
- 不改 `package.json`／`pnpm-lock.yaml`（embedded-postgres 只裝在 `task/run/`）。
- 程式碼不寫註解、不寫 JSDoc；測試只用 synthetic 資料。
- 不做 host Chrome 接線、不做 host shell workspace（那是後面階段）。
- 同一修法失敗兩次就停下，在 `task/notes.md` 寫現象與已試方法後結束。

# 第二輪修訂（上一輪被 watchdog 在 661 秒殺掉，程式大致已寫好，下面是還沒過的部分）

現況：`tests/no-containers.test.ts` 兩個測試通過，typecheck 通過，`composition.ts` 與 `src/providers/no-containers.ts` 已完成，不要重寫。只剩 `scripts/no-containers/` 啟動檢查沒過。

已查到的根因：`pg.mjs` 每次都呼叫 `initialise()`，資料目錄已是合法 cluster 時 initdb 報 `directory ... exists but is not empty`，所以 `boot-check.sh` 第二次起必失敗。

要做：
1. `pg.mjs`：資料目錄已有 `PG_VERSION` 檔就跳過 `initialise()`，直接 `start()`；`createDatabase('nod')` 已存在時略過（已有）。
2. `pg.mjs` 必須能在背景跑：啟動成功後印出 `DATABASE_URL=…` 並讓 postgres 持續執行；`stop` 子命令要能停掉**先前啟動**的那個 postgres（用 `data/postmaster.pid` 讀 PID 發 SIGTERM，不要新建一個 EmbeddedPostgres 實例去 stop，那停不掉舊的）。`boot-check.sh` 要用 `node pg.mjs > log &` 背景啟動並輪詢 log 出現 `DATABASE_URL=`（最多 60 秒），不能前景等它結束。
3. 每個會跑超過 10 秒的指令都要每幾秒印一行進度（例如輪詢迴圈裡 `echo waiting`），否則 watchdog 會當成卡住殺掉。
4. 修完自己先跑 `bash task/verify.sh` 到 exit 0，並連跑兩次確認冪等（資料目錄會被重用，這是預期）。結束時不得留下 postgres 或 tsx 行程（用 `pgrep -fl postgres` 檢查）。
5. 不准刪資料目錄，也不准用 `rm`；冪等靠第 1 點解決。

# 第三輪修訂（驗收已過，第一審 REJECT，只修下面三條，其餘不要動）

實測：`bash task/verify.sh` 連跑兩次都 exit 0，結束後無殘留行程。實作與測試不要重寫。第一審意見在 `task/review.md`，這輪只處理其中三條具體缺陷：

1. 文件 `docs/src/content/docs/deploy/no-containers.md`「Start」段最後的程式碼區塊：第一行 `cd scripts/no-containers && npm install` 之後 shell 已在子目錄，第二行 `bash scripts/no-containers/boot-check.sh` 的路徑會找不到。改成兩行都能從 repo 根目錄照抄執行，例如 `(cd scripts/no-containers && npm install)` 加 `bash scripts/no-containers/boot-check.sh`。
2. `scripts/no-containers/boot-check.sh` health 輪詢的 `curl` 加 `--max-time 2`，讓 90 秒上限成立。
3. `scripts/no-containers/boot-check.sh` 的 cleanup：只有在**這次 boot-check 自己啟動了 pg.mjs**（`PG_PID` 非空）時才呼叫 `pg.mjs stop`，不要在 `PG_PID` 為空時停掉別人已經在跑的 Postgres。

不要處理審查裡「stop 等待 15 秒」那條，那是邊角，不在本輪範圍。
修完跑 `bash task/verify.sh` 到 exit 0，連跑兩次，結束不留行程。不准用 `rm`、`docker`。

# 第四輪修訂（第三輪驗收已過、第一審仍 REJECT，只修兩條，見 task/review.md）

1. `scripts/no-containers/boot-check.sh` health 輪詢改用時間上限：迴圈開始前記 `deadline=$((SECONDS+90))`，每圈檢查 `[ "$SECONDS" -lt "$deadline" ]`，curl 保留 `--max-time 2`。這樣最壞情況也不超過約 92 秒。
2. `scripts/no-containers/boot-check.sh` 新增變數 `PG_OWNED=0`，只有在確認 launcher 已印出 `DATABASE_URL=` 之後才設成 1。cleanup 裡呼叫 `pg.mjs stop` 的那一行只在 `[ "$PG_OWNED" = 1 ]` 時執行；`kill_tree "$PG_PID"` 仍照舊。這樣啟動失敗時不會去停別人已在跑的 Postgres。

其餘不要動。修完跑 `bash task/verify.sh` 到 exit 0，連跑兩次，結束不留行程。不准用 `rm`、`docker`。

# 第五輪修訂（審查已 APPROVE，這輪只補兩個行為測試，不改既有行為，除非測試證明有 bug）

背景：先前兩條缺陷只用 grep 驗收，沒有行為證明。現在補兩支腳本，放 `scripts/no-containers/`，各自能獨立跑、會失敗：

1. `scripts/no-containers/test-owned.sh`：先用 `scripts/no-containers/pg.mjs` 啟動一個 Postgres（當作「別人已在跑的」），再以會失敗的方式跑 `boot-check.sh`（例如給一個必定連不上的設定或 port），斷言：boot-check 非 0 結束，且事後原本那個 Postgres 仍然存活（用 `postmaster.pid` 加 `kill -0` 判斷）。最後腳本自己用 `pg.mjs stop` 收掉自己啟動的那個，不留殘留行程。
2. `scripts/no-containers/test-deadline.sh`：讓 health 永遠不回應（例如 server 指令換成一個只 sleep 的假指令，或指向沒人聽的 port），斷言整個 `boot-check.sh` 在 90 秒內結束且非 0。macOS 沒有 `timeout`，用 bash 自己計時。

若測試證明 boot-check.sh 真有 bug（沒保護既有 Postgres、或超過 90 秒），才修 boot-check.sh，並在 `task/notes.md` 寫明。腳本不得動別人的行程（只准 kill 自己啟動的 PID）。禁用 `docker`、`rm`；資料目錄用新路徑，不要覆蓋既有的。

# 第六輪修訂（第一審 REJECT，見 task/review.md，四點全部成立）

1. 期限必須真的是整個腳本 90 秒：把 `test-deadline.sh` 的門檻改回「elapsed 超過 92 就失敗」。要讓它成立，`boot-check.sh` 的等待迴圈要提早結束，留 20 秒給清理：等待截止時間設為腳本開始後 70 秒（`deadline=$((SECONDS+70))`），訊息改為 `health check did not return 200 within 70 seconds`。成功開機路徑若實測超過 60 秒，在 `task/notes.md` 寫明實測秒數。
2. `test-deadline.sh` 要證明「假 server 真的起來、health 真的沒回應」：假 server 起來後，用 curl 對 health 確認回傳碼是 `000`（連線或逾時），印出 `fake server listening` 與 `health unresponsive confirmed`；Postgres 或假 server 啟動失敗時測試要失敗，不能算通過。
3. 兩支測試都不准碰既有 `scripts/no-containers/data`：腳本開頭 `export NOD_NO_CONTAINERS_PG_DATA="$NC/data-test-deadline"`（`test-owned.sh` 用 `data-test-owned`），boot-check 與 pg.mjs 都會讀這個環境變數。
4. `test-owned.sh` 要真的證明 `PG_OWNED` 保護：「別人的 Postgres」與 boot-check 用同一個 cluster（同資料目錄、同 port，資料目錄來自上一條的環境變數）。流程：先啟動這個 foreign Postgres；跑 boot-check（它啟不起自己的 Postgres 而失敗，這是預期）；事後 foreign Postgres 仍存活。`test-owned.sh` 要接受環境變數 `BOOT_CHECK`（預設 `scripts/no-containers/boot-check.sh`）指定要測哪一份。驗收會拿一份拿掉 `PG_OWNED` 保護的副本來跑，這個測試必須因此失敗。

清理用 `pg.mjs stop` 並確認行程消失，不留殘留行程。禁用 `docker`、`rm`。

## [已作廢，以最後一段「現行條款（第七、八輪合併」為準] 舊現行條款（優先序 AGENTS.md > 本段 > 前面各輪，衝突以本段為準，舊條款作廢，含「只裝在 task/run/」那條）
1. `pg.mjs` 的改動（資料目錄環境變數 `NOD_NO_CONTAINERS_PG_DATA`、以 client 建庫並在失敗時 `pg.stop()`、stop 改讀 `postmaster.pid`）由本輪明文授權；在 `task/notes.md` 逐項寫理由與實測。
2. `pg.mjs stop`：在現有 `matchesCluster` 檢查之外，加回 `ps -p <pid> -o comm=` 含 `postgres` 的檢查，兩者都成立才發 SIGTERM（防 PID 重用誤殺）。
3. `test-deadline.sh`：boot-check 執行中先讀 `data-test-deadline/postmaster.pid` 的 PID；結束後用 `kill -0` 斷言該 PID 已消失（不只看埠）。
4. 兩支測試的 cleanup 一律無條件執行 `node pg.mjs stop`（資料目錄是測試專用），不再依賴「看到 DATABASE_URL 才認領」。
5. 每個超過 10 秒的指令要印進度。結束前 `bash task/verify.sh` exit 0。

## 現行條款（第七、八輪合併；優先序 AGENTS.md > 本段 > 前面各輪，舊條款作廢）
1. `pg.mjs stop`：只在「`ps -p <pid> -o comm=` 含 postgres」與 `matchesCluster` 兩者皆成立才發 SIGTERM。`ps` 任何失敗都視為不符、不發訊號。禁止 `lsof` 退路，禁止複製或改寫 `/bin/ps`，也不得為任何環境限制加退路；遇到環境限制時在回報訊息說明即可，由主 session 處理。
2. `pg.mjs stop` 的等待迴圈印 `waiting for postgres to exit`，等待上限 10 秒。
3. 兩支測試啟動 Postgres 後立刻讀 `postmaster.pid` 第一行記下本次自己啟動的 PID（`MY_PG_PID`）。cleanup：先 `node pg.mjs stop`（輸出不得導向 /dev/null），若 `MY_PG_PID` 仍活著，對該 PID 發 SIGTERM 並有上限（30 次）等待、印進度；仍活著就印錯誤並 exit 1。不得用單獨的 `|| true` 吞掉 stop 失敗。
4. 所有權：啟動前若測試資料目錄的 `postmaster.pid` 存在且其 PID 仍活著，印 `stale postmaster.pid with live pid` 並 exit 1（不停止那個行程）；本次啟動失敗時 cleanup 不得停既有 PID。
5. 期限：`boot-check.sh` cleanup 的 HTTP 等待最多 10 次×0.5 秒；70 秒等待加清理穩定低於 92 秒；`test-deadline.sh` 的 92 秒斷言維持。
6. `task/verify.sh` 的突變檢查擷取突變副本跑 `test-owned.sh` 的輸出，且須含 `removed by boot-check`。
7. `task/notes.md` 由主 session 管；只改 `scripts/no-containers/*`。每個超過 10 秒的指令印進度。結束前 `bash task/verify.sh` exit 0。
