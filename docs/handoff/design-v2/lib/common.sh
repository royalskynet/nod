# 由各工單 verify.sh source；cwd 必須是 nod repo 根目錄（/Users/51mini/dev/nod-live 或其 worktree）。
LIB=${DESIGN_V2:-docs/handoff/design-v2}/lib
if ! test -f package.json || ! test -d src/web/muse; then
  echo "verify: 請在 nod repo 根目錄執行" >&2
  exit 2
fi
P=".local/verify-$$"
mkdir -p "$P"
trap 'rm -rf "$P"' EXIT
cp "$LIB/dom-probe.ts" "$P/dom-probe.ts"

probe() {
  pnpm exec tsx "$P/$1"
}

no_comments() {
  local f
  for f in "$@"; do
    if ! test -f "$f"; then
      echo "verify: 缺少檔案 $f" >&2
      return 1
    fi
    if grep -nE '^[[:space:]]*(//|/\*)' "$f"; then
      echo "verify: $f 內有註解（AGENTS.md 禁止）" >&2
      return 1
    fi
  done
}

no_new_deps() {
  if ! git diff --quiet HEAD -- package.json pnpm-lock.yaml; then
    echo "verify: 不可變更依賴（package.json／pnpm-lock.yaml）" >&2
    return 1
  fi
}

new_files_formatted() {
  local files
  files="$(git ls-files --others --exclude-standard -- src tests | grep -E '\.(ts|tsx|css)$' || true)"
  if [ -n "$files" ]; then
    printf '%s\n' "$files" | tr '\n' '\0' | xargs -0 pnpm exec prettier --check
  fi
}

static_checks() {
  pnpm exec tsc --noEmit -p .
  pnpm exec oxlint
  node scripts/check-architecture.mjs
  new_files_formatted
}

muse_regression() {
  pnpm exec tsx --test tests/muse-shell.test.ts tests/muse-wiring.test.ts tests/muse-assistant-panel.test.ts
}

no_width_media() {
  if grep -rnE '@media[^{]*(max|min)-width' src/web/muse --include='*.css'; then
    echo "verify: src/web/muse 的寬度斷點要寫成 @container muse (…)，不可用 @media 寬度查詢" >&2
    return 1
  fi
}
