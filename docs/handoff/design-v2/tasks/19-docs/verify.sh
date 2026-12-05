#!/usr/bin/env bash
set -e
if ! test -f package.json || ! test -d docs/src/content/docs; then
  echo "verify: 請在 nod repo 根目錄執行" >&2
  exit 2
fi
C=docs/src/content/docs/deploy/configuration.md
M=docs/src/content/docs/deploy/muse-skin.md
A=docs/src/content/docs/how-it-works/agent-runtime.md
for name in NOD_LADDER_SEARCH NOD_CLAUDE_MEM_URL NOD_CLAUDE_MEM_TOKEN NOD_CLAUDE_MEM_AGENT NOD_CLAUDE_MEM_UI; do
  grep -q "\`$name\`" "$C"
  grep -rq "$name" src/server
done
if grep -q "title-only empty states" "$M"; then
  echo "verify: muse-skin.md 還留著舊的 Limits 敘述" >&2
  exit 1
fi
grep -q "^## API" "$M"
grep -q "^## Layout" "$M"
grep -q "nod.muse.layout" "$M"
grep -rq "nod.muse.layout" src/web/muse
for route in /api/muse/spaces /api/muse/library /api/muse/library/file /api/muse/goals /api/muse/ideas /api/muse/feed /api/muse/search; do
  grep -q "$route" "$M"
  grep -rq "$route" src/server/muse
done
grep -q "muse/goals.json" "$M"
grep -q "host_memory_search" "$A"
grep -q "NOD_LADDER_SEARCH" "$A"
if grep -nE "tail[0-9a-f]+\.ts\.net|37702.*token|/Users/" "$C" "$M" "$A"; then
  echo "verify: 文件不可含真實主機名稱或本機路徑" >&2
  exit 1
fi
if ! git diff --quiet HEAD -- src tests package.json; then
  echo "verify: 本工單只能改 docs" >&2
  exit 1
fi
pnpm exec prettier --check "$C" "$M" "$A"
