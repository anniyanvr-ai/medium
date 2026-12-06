#!/usr/bin/env bash
#
# Add one small commit to the lab's throwaway repo so the finish workflow has a
# real diff to read. Run this after 02-start-issue.mjs --apply.
#
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$HERE/sample-repo"

if [[ ! -d "$REPO/.git" ]]; then
  echo "sample repo not found. Run: bash lab/setup-repo.sh" >&2
  exit 1
fi

branch="$(git -C "$REPO" branch --show-current)"
if [[ "$branch" == "main" || "$branch" == "master" ]]; then
  echo "You are on $branch. Run scripts/02-start-issue.mjs ABC-101 --apply first." >&2
  exit 1
fi

if grep -q "redirectTarget" "$REPO/src/app.js" 2>/dev/null; then
  echo "sample change already present on $branch"
  exit 0
fi

cat >> "$REPO/src/app.js" <<'EOF'

export function redirectTarget(path) {
  // Keep the deep link after an expired session.
  return path || "/dashboard";
}
EOF

git -C "$REPO" add src/app.js
git -C "$REPO" \
  -c user.name="Jira Lab" \
  -c user.email="jira-lab@example.invalid" \
  commit -q -m "Preserve deep link after SSO redirect"

echo "committed a sample change on $branch"
