#!/usr/bin/env bash
# 用法：drive.sh <worktree> [resume:]<task-id>...  resume: 表示 task/ 已暫存且有 review.md，直接走修正輪
# 每張：暫存→動工前驗收必須失敗→ds-dispatch(含第一審)→獨立重跑 verify→本機提交。
# 審查 REJECT：review.md 併入 SPEC，verify 加 fix-round 檔案檢查（避免 SKIPPED），最多 3 輪。無法自動處理就 HALT。
set -u
W="$1"; shift
D="$HOME/.nod-live"; S="$HOME/.claude/skills/ds-claude/scripts"
TASKS="$HOME/dev/ether-projects/plans/nod-nodocker-20261203/design-v2/tasks"
LOG="$D/drive-$(basename "$W").log"
halt(){ echo "HALT $*" | tee -a "$LOG"; echo "$*" > "$D/drive-halt-$(basename "$W").txt"; exit 1; }
say(){ echo "[$(date +%H:%M:%S)] $*" | tee -a "$LOG"; }
cd "$W" || halt "no worktree $W"
rm -f "$D/drive-halt-$(basename "$W").txt"
for spec in "$@"; do
  fix=0; chk=0; case "$spec" in resume:*) fix=1; spec="${spec#resume:}" ;; check:*) chk=1; spec="${spec#check:}" ;; esac
  t="$spec"
  [ -d "$TASKS/$t" ] || halt "no task dir $t"
  if [ "$fix" = 0 ] && [ "$chk" = 0 ]; then
    bash "$D/stage-task.sh" "$t" "$W" || halt "stage $t"
    if bash task/verify.sh >"$D/pre-$t.log" 2>&1; then halt "$t: verify 動工前就過，工單無效"; fi
    say "$t staged, pre-verify fails (ok)"
  fi
  round=0; retry=0
  while :; do
    if [ "$fix" = 1 ]; then
      round=$((round+1)); while [ -e "task/fix-round-${round}.md" ]; do round=$((round+1)); done; [ "$round" -le 8 ] || halt "$t: 審查 3 輪仍未過"
      grep -q 'VERDICT: REJECT' task/review.md 2>/dev/null || halt "$t: 沒有 REJECT 的 review.md"
      { echo; echo "## 審查退回（第 ${round} 輪，必須逐點處理）"; cat task/review.md; echo
        echo "必須實際修改 scope 內檔案以處理意見（驗收會比對內容雜湊）；不得刪弱既有測試；不要建立 task/ 底下的新檔。"; } >> task/SPEC.md
      h=$(git ls-files -co --exclude-standard -- $(cat task/scope.txt) | sort | xargs cat | shasum | cut -c1-40)
      echo "[ \"\$(git ls-files -co --exclude-standard -- \$(cat task/scope.txt) | sort | xargs cat | shasum | cut -c1-40)\" != \"$h\" ]" >> task/verify.sh
      fix=0
    fi
    if [ "$chk" = 1 ]; then rc=99; chk=0; else
    bash "$S/ds-dispatch.sh" "$W" mid >"$D/disp-$t-$round.log" 2>&1; rc=$?; fi
    say "$t round=$round dispatch rc=$rc"
    case "$rc" in
      0) break ;;
      5) fix=1 ;;
      4) halt "$t: SKIPPED（驗收動工前就過），看 $D/disp-$t-$round.log" ;;
      *) # 逾時／空轉等：實作可能已完成，改看獨立驗收；過了就單獨跑第一審
         if bash task/verify.sh >"$D/post-$t.log" 2>&1; then
           say "$t dispatch rc=$rc 但 verify 已過，補跑第一審"
           bash "$S/ds-run.sh" "$W" --review --spec "$W/task/SPEC.md" >"$D/rev-$t-$round.log" 2>&1; rr=$?
           say "$t review rc=$rr"
           if [ "$rr" = 0 ]; then break; fi
           grep -q 'VERDICT: REJECT' task/review.md 2>/dev/null && { fix=1; continue; }
           halt "$t: 補審出錯 rc=$rr，看 $D/rev-$t-$round.log"
         else
           round=$((round+0)); [ "${retry:-0}" -lt 1 ] || halt "$t: dispatch rc=$rc 且 verify 未過（已重試），看 $D/disp-$t-$round.log"
           retry=1; say "$t dispatch rc=$rc verify 未過，重派一次"
         fi ;;
    esac
  done
  bash task/verify.sh >"$D/post-$t.log" 2>&1 || halt "$t: dispatch PASS 但獨立 verify 失敗，看 $D/post-$t.log"
  say "$t independent verify PASS"
  { git add -A -- . ':!task' ':!.local' && git commit -q -m "feat(muse): 工單 $t" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"; } >"$D/commit-$t.log" 2>&1 || halt "$t: commit 失敗，看 $D/commit-$t.log"
  say "$t committed $(git rev-parse --short HEAD)"
done
say "ALL DONE: $*"
