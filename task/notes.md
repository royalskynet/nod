# 後端第七輪筆記
- `pg.mjs` 改動（資料目錄環境變數、client 建庫失敗時 `pg.stop()`、stop 讀 `postmaster.pid`）由第六輪現行條款授權。
- 本輪：移除 `lsof` 退路，stop 只在 `ps comm` 含 postgres 且 `matchesCluster` 成立時發 SIGTERM；等待迴圈印進度；trap 有上限等待並在 PID 仍活著時 exit 1；突變檢查比對斷言訊息。

## 第八輪
- 移除 `ps` EPERM 時複製 `/bin/ps` 的退路（超出授權，且與「ps 失敗就視為不符」相反）。沙箱內 `ps` 失敗時，測試改由 `MY_PG_PID`（本次自己啟動的 PID）收尾，不靠 `pg.mjs stop`。
- 測試所有權：啟動前遇到仍存活的既有 `postmaster.pid` 一律失敗，不停止它。
- 期限：cleanup 的 HTTP 等待與 stop 等待各縮短，使 70 秒＋清理 < 92 秒。
