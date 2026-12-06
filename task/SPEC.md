# 後端第 5 輪：逐步照做（共 6 步，每步做完立刻存檔並跑該步的檢查指令）
工作目錄 `/Users/51mini/dev/nod-nodocker`。只改 `scripts/no-containers/` 內的檔案。你的沙箱 `ps` 不可用，所以不要執行 `boot-check.sh`、`test-*.sh`、`pg.mjs`，也不要啟動 postgres。完成條件是 `VERIFY_STATIC=1 bash task/verify.sh` exit 0；失敗時它會印出 `verify: missing -> ...` 告訴你缺哪一項。每一步完成就存檔，不要等全部做完才存。

## 步驟 1：boot-check.sh 的 HTTP 清理迴圈
檔案 `scripts/no-containers/boot-check.sh`，函式 `cleanup()` 內：
- 舊：`for _ in $(seq 1 20); do` → 新：`for _ in $(seq 1 10); do`
- 舊：`curl -s -o /dev/null --max-time 1 "http://127.0.0.1:$PORT/api/health" || break` → 新：把 `--max-time 1` 改成 `--max-time 0.5`
檢查：`grep -n 'seq 1 10' scripts/no-containers/boot-check.sh` 要有一行；`grep -n 'max-time 0.5' scripts/no-containers/boot-check.sh` 要有一行。

## 步驟 2：boot-check.sh 的健康檢查期限改 70 秒
同一檔案開頭：
- 舊：`HEALTH_TIMEOUT_SECONDS="${BOOT_HEALTH_TIMEOUT_SECONDS:-90}"` → 新：把 `:-90` 改成 `:-70`
檔案結尾：
- 舊：`echo 'health check did not return 200 within 90 seconds' >&2` → 新：`echo "health check did not return 200 within $HEALTH_TIMEOUT_SECONDS seconds" >&2`（注意改成雙引號）
檢查：`grep -n 'BOOT_HEALTH_TIMEOUT_SECONDS:-70' scripts/no-containers/boot-check.sh` 要有一行。

## 步驟 3：兩支測試在等 DATABASE_URL 之前就記下 PID
檔案 `scripts/no-containers/test-owned.sh` 與 `scripts/no-containers/test-deadline.sh`，各自找到這段迴圈：
```
for i in $(seq 1 60); do
  line="$(grep '^DATABASE_URL=' "$LOG" | tail -1 || true)"
```
在 `for` 行的下一行、`line=` 行的上一行，插入這三行（`$DATA_DIR` 是檔案裡已有的資料目錄變數，用你在檔案中看到的那個名稱）：
```
  if [ -z "$MY_PG_PID" ] && [ -f "$DATA_DIR/postmaster.pid" ]; then
    MY_PG_PID="$(sed -n '1p' "$DATA_DIR/postmaster.pid")"
  fi
```
後面原本驗證 PID 的 `MY_PG_PID="$(sed -n '1p' ...)"`、`case` 和 `kill -0` 都保留不動。
檢查：兩個檔案中，第一個 `MY_PG_PID="$(` 的行號都要小於第一個含 `^DATABASE_URL=` 的行號：`grep -n -E 'MY_PG_PID="\$\(|\^DATABASE_URL=' scripts/no-containers/test-owned.sh | head -3`。

## 步驟 4：兩支測試 cleanup 在 MY_PG_PID 為空時的行為
兩支測試的 `cleanup`（找 `if [ -z "$MY_PG_PID" ]; then` 那段）維持現狀即可，步驟 3 已讓它在 postgres 啟動後不會是空的。這一步不用改，只要確認該段仍在。

## 步驟 5：pg.mjs:15 的 oxlint 錯誤
檔案 `scripts/no-containers/pg.mjs` 第 13 到 18 行附近有 `Number.parseInt(` 呼叫，oxlint 規則 `unicorn/prefer-number-coercion` 要求改成 `Math.trunc(Number(...))`。把 `Number.parseInt(X, 10)` 改成 `Math.trunc(Number(X))`，X 是原本第一個參數整段不變。
檢查：`pnpm exec oxlint scripts/no-containers` exit 0。

## 步驟 6：總檢查
跑 `VERIFY_STATIC=1 bash task/verify.sh`。若印出 `verify: missing -> ...`，只補那一項再重跑。禁止改 `task/verify.sh`；禁止 commit、push；`pg.mjs` 的 `pg.createDatabase('nod')` 保持原樣。

## 第 1 輪 verify 失敗（自動附加）
ℹ todo 0
ℹ duration_ms 3184.33875

> nod@0.1.0 typecheck /Users/51mini/dev/nod-nodocker
> bun check --no-script

✓ No type errors in 550 files [380.20ms]
mutation not caught by the ownership assertion

## 第 2 輪 verify 失敗（自動附加）
ℹ todo 0
ℹ duration_ms 3179.329375

> nod@0.1.0 typecheck /Users/51mini/dev/nod-nodocker
> bun check --no-script

✓ No type errors in 550 files [398.53ms]
test-owned did not detect removed PG_OWNED guard

## 實測後的偏離說明（主 session，供審查）
1. 停止 postgres 改用 SIGINT 而非 SIGTERM：SIGTERM 是 postgres 的 smart shutdown，會等所有連線關閉，測試中實測停止 30 次等待後仍在跑（`still running after stop`）；SIGINT 是 fast shutdown，實測 `test-owned.sh` 與 `test-deadline.sh` 才能 exit 0 且無殘留行程。
2. 兩支測試 cleanup 改為先終止 launcher 再停 postgres（launcher 握著連線）。
3. `boot-check.sh` 的 `NOD_BOOT_CHECK_FAKE_SERVER=1` 分支與 `pg.mjs` 的 `NOD_NO_CONTAINERS_PG_DATA` 是 `test-deadline.sh`、`test-owned.sh` 需要的測試掛鉤；預設行為不變。
4. 完整 `task/verify.sh` 連跑兩次 exit 0，皆印 `behavioural: ran`。
5. 第一審退回後補：`.gitignore` 加入 `data-test-*/` 與 `test-*.log`（測試資料目錄與紀錄不屬於交付）；`boot-check.sh` 的既有程序辨識（`postmaster.pid`）改讀與 `pg.mjs` 相同的資料目錄變數 `NOD_NO_CONTAINERS_PG_DATA`（預設仍是 `$NC/data`），所有權判斷與實際操作目錄一致。
6. 第二次退回後補：`test-deadline.sh` 另斷言 boot-check 紀錄含 `health check did not return 200 within 70 seconds` 且耗時至少 65 秒（確實因期限到期失敗，不是提前異常退出）；`pg.mjs` 資料目錄改用 `||`，空字串與 boot-check 的 `:-` 一致回退預設目錄。
7. 第四次退回後補：兩支測試提前擷取 PID 時只接受大於 1 的純數字；`stop_my_postgres` 在發送訊號前再驗證 PID 為正整數（拒絕 0、1、非數字，印訊息並回傳失敗），並確認該行程 `comm` 含 postgres 才發訊號。
8. 第五次退回後補：`test-deadline.sh` 第二次啟動（boot-check 階段）也改為一出現 `postmaster.pid` 就驗證（純數字且大於 1）並記錄 PID，不再等 `postgres up:` 才記；迴圈在已有 PID 且看到 `postgres up:` 時結束。啟動失敗時清理仍會因 PID 已記錄而停掉自己啟動的 postgres。
