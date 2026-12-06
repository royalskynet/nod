# 後端第九輪（短版，只含現行條款；歷史在 task/SPEC.full.md，僅供查閱）
背景：`scripts/no-containers/` 是免 docker 啟動 nod 的工具（`pg.mjs` 管 embedded-postgres，`boot-check.sh` 開機檢查，`test-owned.sh`／`test-deadline.sh` 為行為測試）。這輪只修 `pg.mjs` 與兩支測試腳本的收尾邏輯，範圍 `scripts/no-containers/*`。

## 環境限制（重要）
你的沙箱內 `ps` 會回 EPERM，所以你不能執行也不需要執行 `boot-check.sh`、`test-owned.sh`、`test-deadline.sh`、`node pg.mjs`、任何 postgres 行程。你的完成條件只有：`VERIFY_STATIC=1 bash task/verify.sh` exit 0（靜態檢查）。行為驗證由主 session 在可用 `ps` 的環境另跑完整版，你不必也不得為此加任何退路。這一輪若再發現自己卡在某個環境限制，立刻在回報訊息說明並停手，不要複製或改寫系統工具。

1. `pg.mjs stop`：只在「`ps -p <pid> -o comm=` 含 postgres」與 `matchesCluster` 兩者皆成立才發 SIGTERM。`ps` 任何失敗都視為不符、不發訊號。禁止 `lsof` 退路，禁止複製或改寫 `/bin/ps`，也不得為任何環境限制加退路；遇到環境限制時在回報訊息說明即可，由主 session 處理。
2. `pg.mjs stop` 的等待迴圈印 `waiting for postgres to exit`，等待上限 10 秒。
3. 兩支測試啟動 Postgres 後立刻讀 `postmaster.pid` 第一行記下本次自己啟動的 PID（`MY_PG_PID`）。cleanup：先 `node pg.mjs stop`（輸出不得導向 /dev/null），若 `MY_PG_PID` 仍活著，對該 PID 發 SIGTERM 並有上限（30 次）等待、印進度；仍活著就印錯誤並 exit 1。不得用單獨的 `|| true` 吞掉 stop 失敗。
4. 所有權：啟動前若測試資料目錄的 `postmaster.pid` 存在且其 PID 仍活著，印 `stale postmaster.pid with live pid` 並 exit 1（不停止那個行程）；本次啟動失敗時 cleanup 不得停既有 PID。
5. 期限：`boot-check.sh` cleanup 的 HTTP 等待最多 10 次×0.5 秒；70 秒等待加清理穩定低於 92 秒；`test-deadline.sh` 的 92 秒斷言維持。
6. `task/verify.sh` 的突變檢查擷取突變副本跑 `test-owned.sh` 的輸出，且須含 `removed by boot-check`。
7. 只改 `scripts/no-containers/*`；`task/notes.md` 由主 session 管。每個超過 10 秒的指令印進度。

## 第 1 輪 verify 失敗（自動附加）
pg.mjs still copies /bin/ps

## 第 2 輪第一審退回（自動附加，逐項照辦；若與 AGENTS.md 衝突以 AGENTS.md 為準）
1. **目標未完整達成。** `scripts/no-containers/test-owned.sh:98`、`scripts/no-containers/test-deadline.sh:109` 都先等待 `DATABASE_URL`，之後才記錄 PID（分別第 119、130 行）。若 Postgres 已啟動，但 launcher 在輸出前失敗，cleanup 因 `MY_PG_PID` 為空直接返回（兩檔第 28、36 行），可能留下 Postgres。

2. **需求未全部落實。** `scripts/no-containers/boot-check.sh:23` 的 HTTP cleanup 雖限 10 次，每次仍包含最多 1 秒的 curl 加 0.5 秒 sleep（第 24–25 行），總上限可達約 15 秒，不符合 `task/SPEC.md:11` 的 10 次×0.5 秒要求。

3. **未見削弱既有驗收。** `scripts/no-containers/test-deadline.sh:244` 保留 92 秒斷言；`task/verify.sh:45`、`task/verify.sh:46` 保留突變輸出擷取與指定訊息檢查。但上述缺陷未被靜態驗收涵蓋。

4. **存在超出本輪目的的變更。** `scripts/no-containers/pg.mjs:56` 至第 66 行改寫建立資料庫的實作；`task/SPEC.md:2` 限定本輪修正收尾邏輯，缺少此改寫必要性的證據。

5. **未見新增私人憑證或個資；仍有資源遺留風險。** 第一項的 PID 記錄空窗會使 cleanup 漏停自己啟動的 Postgres，未滿足安全收尾目標。


## 第 3 輪背景變更（主 session 追加）
- 基底已更新為 `origin/main` 合併後的版本（`pg.mjs` 已含 `comm=` 檢查且無 `/bin/ps` 複製，`boot-check.sh` 已含 PG_PREEXISTING）。`test-owned.sh`／`test-deadline.sh` 是工作樹內未追蹤的檔案（上一輪成果）。第 2 輪的 `pg.mjs` 改寫不要重做，除非 `VERIFY_STATIC=1 bash task/verify.sh` 要求。
- 退回項 1：兩支測試要在等 `DATABASE_URL` 之前就記下 `MY_PG_PID`（例如啟動後立刻從資料目錄 `postmaster.pid` 取得，或 launcher 的 `$!`）。cleanup 在 `MY_PG_PID` 為空時，改讀資料目錄的 `postmaster.pid` 並確認該行程的 `comm` 是 postgres 且不是啟動前就存在的，才可停。
- 退回項 2：`boot-check.sh` cleanup 的 HTTP 等待改為 `seq 1 10`，curl 加 `--max-time 0.5`，sleep 0.5。
- 退回項 4：`pg.mjs` 的 `pg.createDatabase('nod')` 保持原樣，不得改寫。
- 不得 commit、不得 push；提交由 wave.sh 處理。

## 第 1 輪 verify 失敗（自動附加）
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 3188.00225

> nod@0.1.0 typecheck /Users/51mini/dev/nod-nodocker
> bun check --no-script

✓ No type errors in 550 files [379.92ms]

## 第 3 輪卡點說明（主 session）
前兩輪 Devin 零 diff，因為 verify 靜默失敗。現已改成每條缺項都印 `verify: missing -> ...`。先跑 `VERIFY_STATIC=1 bash task/verify.sh` 看第一個缺項，逐項補到 exit 0：包含 `boot-check.sh` 要有 70 秒期限（`SECONDS+70`）、`test-deadline.sh` 的 92 秒斷言、`pg.mjs stop` 的 `waiting for postgres to exit`、兩支測試的 stale pid 守衛與 `MY_PG_PID`，以及 `pg.mjs:15` 的 oxlint 錯誤（改成 `Math.trunc(Number(...))`）。

## 第 1 輪 verify 失敗（自動附加）
ℹ todo 0
ℹ duration_ms 3995.419833

> nod@0.1.0 typecheck /Users/51mini/dev/nod-nodocker
> bun check --no-script

✓ No type errors in 550 files [668.14ms]
verify: missing -> 'SECONDS+70' scripts/no-containers/boot-check.sh
