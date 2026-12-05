#!/usr/bin/env bash
# 端對端驗收：真 Nod server＋真 claude-mem＋真 ladder-search。
# 只印狀態碼、筆數、欄位名稱與固定選項；不印 token、不印任何記憶內文或檔名。
# 用法：bash e2e.sh            （全部段落）
#       bash e2e.sh --no-web   （略過真的上網搜尋）
set -u
RUN="$HOME/.nod-live/run-server.sh"
TOKEN_FILE="$HOME/.nod-live/token"
LADDER="${NOD_LADDER_SEARCH:-$HOME/dev/ladder-search/skills/ladder-search/scripts/ladder-bot}"
MEM_URL="${NOD_CLAUDE_MEM_URL:-http://127.0.0.1:37702}"
PORT="$(grep -o 'PORT=[0-9]*' "$RUN" | head -1 | cut -d= -f2)"
PUBLIC="$(grep -o 'NOD_PUBLIC_URL=[^ ]*' "$RUN" | head -1 | cut -d= -f2-)"
HOST_HEADER="$(printf '%s' "$PUBLIC" | sed -E 's#^https?://##; s#/.*$##')"
BASE="http://127.0.0.1:${PORT:-4377}"
fail=0
pass() { printf 'PASS  %s\n' "$1"; }
bad() { printf 'FAIL  %s\n' "$1"; fail=$((fail + 1)); }
skip() { printf 'SKIP  %s\n' "$1"; }
check() { if [ "$2" = "$3" ]; then pass "$1 ($2)"; else bad "$1 (got $2, want $3)"; fi; }
api() {
  local method="$1" path="$2" body="${3:-}"
  if [ -n "$body" ]; then
    curl -s -m 20 -X "$method" -H "Host: $HOST_HEADER" -H "Authorization: Bearer $(cat "$TOKEN_FILE")" \
      -H 'content-type: application/json' --data "$body" "$BASE$path"
  else
    curl -s -m 20 -X "$method" -H "Host: $HOST_HEADER" -H "Authorization: Bearer $(cat "$TOKEN_FILE")" "$BASE$path"
  fi
}
code() {
  curl -s -m 20 -o /dev/null -w '%{http_code}' -X "$1" -H "Host: $HOST_HEADER" ${3:+-H "Authorization: Bearer $(cat "$TOKEN_FILE")"} "$BASE$2"
}

echo "## 1. 驗證與路由"
check "無金鑰 GET /api/muse/spaces" "$(code GET /api/muse/spaces)" 401
check "無金鑰 GET /api/muse/feed" "$(code GET /api/muse/feed)" 401
check "有金鑰 GET /api/muse/spaces" "$(code GET /api/muse/spaces auth)" 200

echo "## 2. Library 對應真實工作區"
spaces="$(api GET /api/muse/spaces)"
echo "spaces: available=$(printf '%s' "$spaces" | jq -r .available) count=$(printf '%s' "$spaces" | jq '.spaces | length')"
check "spaces.available" "$(printf '%s' "$spaces" | jq -r .available)" true
thread_dir="$(find "$HOME/.nod-live/data/workspaces" -mindepth 1 -maxdepth 1 -type d -name '*-*-*-*-*' | head -1)"
want="$(find "$thread_dir" -mindepth 1 -maxdepth 1 -type d ! -name '.*' ! -type l | wc -l | tr -d ' ')"
got="$(printf '%s' "$spaces" | jq '[.spaces[] | select(.id != "_root")] | length')"
check "空間數＝主機工作區第一層資料夾數" "$got" "$want"
files="$(api GET '/api/muse/library?kind=files')"
echo "library files: count=$(printf '%s' "$files" | jq '.files | length') truncated=$(printf '%s' "$files" | jq -r .truncated) keys=$(printf '%s' "$files" | jq -c '.files[0] | keys')"
check "穿越路徑被拒" "$(code GET '/api/muse/library/file?space=_root&path=..%2F..%2Ftoken' auth)" 400

echo "## 3. Goals 寫入→檔案落地→刪除"
marker="e2e-synthetic-$(date +%s)"
created="$(api POST /api/muse/goals "{\"title\":\"$marker\"}")"
gid="$(printf '%s' "$created" | jq -r '.goal.id // empty')"
if [ -n "$gid" ]; then pass "POST goal"; else bad "POST goal"; fi
if grep -q "$marker" "$thread_dir/muse/goals.json" 2>/dev/null; then pass "goals.json 已寫入主機工作區"; else bad "goals.json 沒有這筆"; fi
if docker exec nod-workspace sh -c "grep -q '$marker' /workspace/$(basename "$thread_dir")/muse/goals.json" 2>/dev/null; then
  pass "容器內 Agent 看得到同一份 goals.json"
else
  bad "容器內看不到 goals.json"
fi
check "DELETE goal" "$(code DELETE "/api/muse/goals/$gid" auth)" 204
if grep -q "$marker" "$thread_dir/muse/goals.json" 2>/dev/null; then bad "刪除後仍在檔案內"; else pass "刪除後已不在檔案內"; fi

echo "## 4. Feed／Search"
feed="$(api GET /api/muse/feed)"
echo "feed: sources=$(printf '%s' "$feed" | jq -c .sources) cards=$(printf '%s' "$feed" | jq '.cards | length') by_source=$(printf '%s' "$feed" | jq -c '[.cards[].source] | group_by(.) | map({(.[0]): length}) | add')"
check "feed.sources.files" "$(printf '%s' "$feed" | jq -r .sources.files)" ok
search="$(api GET '/api/muse/search?q=md')"
echo "search: files=$(printf '%s' "$search" | jq '.files | length') goals=$(printf '%s' "$search" | jq '.goals | length') ideas=$(printf '%s' "$search" | jq '.ideas | length') memory=$(printf '%s' "$search" | jq '.memory | length') sources=$(printf '%s' "$search" | jq -c .sources)"

echo "## 5. claude-mem"
check "claude-mem /api/readiness" "$(curl -s -m 5 -o /dev/null -w '%{http_code}' "$MEM_URL/api/readiness")" 200
probe="$(curl -s -m 10 "$MEM_URL/api/search?query=test&limit=1&format=json")"
echo "claude-mem /api/search?format=json 形狀: top_keys=$(printf '%s' "$probe" | jq -c 'keys')"
check "search 有 observations 陣列" "$(printf '%s' "$probe" | jq -r '.observations | type')" array
for field in id title narrative created_at; do
  check "observation 列有 $field" "$(printf '%s' "$probe" | jq -r --arg f "$field" '(.observations[0] // {}) | has($f)')" true
done
recent="$(curl -s -m 10 "$MEM_URL/api/observations?limit=1&offset=0")"
echo "claude-mem /api/observations 形狀: top_keys=$(printf '%s' "$recent" | jq -c 'if type == "object" then keys else "array" end')"
check "observations 有 items 陣列" "$(printf '%s' "$recent" | jq -r '.items | type')" array
if grep -q 'NOD_CLAUDE_MEM_UI=1' "$RUN"; then
  check "feed.sources.memory（UI 開關已開）" "$(printf '%s' "$feed" | jq -r .sources.memory)" ok
  n="$(printf '%s' "$feed" | jq '[.cards[] | select(.source == "memory")] | length')"
  if [ "$n" -gt 0 ]; then pass "feed 內有 memory 卡片 ($n)"; else bad "feed 沒有 memory 卡片"; fi
else
  check "feed.sources.memory（UI 開關未開）" "$(printf '%s' "$feed" | jq -r .sources.memory)" off
fi
for target in host.docker.internal 192.168.5.2 host.lima.internal; do
  c="$(docker exec nod-workspace sh -c "curl -s -m 3 -o /dev/null -w '%{http_code}' http://$target:${MEM_URL##*:}/api/health" 2>/dev/null)"
  case "$c" in
    200) bad "容器可直接連到主機 claude-mem（$target）：私人記憶對 Agent 的指令工具是開放的" ;;
    *) pass "容器連不到主機 claude-mem（$target，code=${c:-none}）" ;;
  esac
done

echo "## 6. ladder-search（真的上網）"
if [ "${1:-}" = "--no-web" ]; then
  skip "略過上網段"
else
  if grep -q 'NOD_LADDER_SEARCH=' "$RUN"; then pass "run-server.sh 已設定 NOD_LADDER_SEARCH"; else bad "run-server.sh 未設定 NOD_LADDER_SEARCH"; fi
  hits="$("$LADDER" search "IANA example domains" --max 3 2>/dev/null)"; rc=$?
  echo "ladder search: rc=$rc hits=$(printf '%s\n' "$hits" | grep -c 'http')"
  check "ladder search rc" "$rc" 0
  row="$(CAMOFOX_URL=http://127.0.0.1:9 "$LADDER" read https://example.com --max-chars 2000 2>/dev/null)"; rc=$?
  echo "ladder read: rc=$rc status=$(printf '%s' "$row" | cut -f2) rung=$(printf '%s' "$row" | cut -f3) body_chars=$(printf '%s' "$row" | cut -f5 | wc -c | tr -d ' ')"
  check "ladder read status" "$(printf '%s' "$row" | cut -f2 | cut -c1-3)" 200
fi

echo "## 7. 需人工或會花模型費用的檢查（本腳本不自動做）"
echo "MANUAL 在 Muse 聊天室請 Pi「上網查 IANA example domains 並附來源」，確認活動列出現 web_search，且 srv.log 無 ladder 錯誤。"
echo "MANUAL NOD_CLAUDE_MEM_AGENT=1 時，請 Pi「查一下先前 session 做過什麼」，確認出現 host_memory_search；關掉開關重啟後該工具消失。"
echo "MANUAL 手機 390px：底部「More」升起面板；Library 類別下拉六項；Goals 新增／勾選／刪除。"
echo
if [ "$fail" -eq 0 ]; then echo "E2E RESULT: PASS"; else echo "E2E RESULT: FAIL ($fail)"; fi
exit "$fail"
