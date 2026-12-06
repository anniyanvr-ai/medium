#!/usr/bin/env bash
#
# Create a throwaway git repository for the local Jira lab.
# The repo is ignored by git and safe to delete.
#
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$HERE/sample-repo"

if [[ -d "$REPO/.git" ]]; then
  echo "sample repo already exists: $REPO"
  exit 0
fi

mkdir -p "$REPO/src"
cat > "$REPO/README.md" <<'EOF'
# Sample app

Throwaway repository for the egolite-jira-automation lab.
EOF

cat > "$REPO/src/app.js" <<'EOF'
export function greet(name) {
  return `Hello, ${name}!`;
}
EOF

cat > "$REPO/.gitignore" <<'EOF'
node_modules/
.egolite/
EOF

git -C "$REPO" init -q -b main
git -C "$REPO" add README.md src/app.js .gitignore
git -C "$REPO" \
  -c user.name="Jira Lab" \
  -c user.email="jira-lab@example.invalid" \
  commit -q -m "Initial sample app"

echo "sample repo: $REPO"
