#!/bin/bash
# Publish site/, with its data, on the gh-pages branch: one commit without history, replaced each time.
# ./deploy.sh [remote]    (default: origin)
set -euo pipefail
cd "$(dirname "$0")"
REMOTE=${1:-origin}
for f in config index months words curve/0; do
  [ -f "site/data/$f.json" ] || { echo "site/data/$f.json is missing: run export.py first" >&2; exit 1; }
done
# a separate index: the current branch and its staged changes are not touched
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
export GIT_INDEX_FILE="$TMP/index"
git --work-tree=site add --all --force -- . ':(exclude,glob)**/.DS_Store'     # --force: site/data/ is in .gitignore
COMMIT=$(git commit-tree "$(git write-tree)" -m "Site built from $(git rev-parse --short HEAD)")
git push --force "$REMOTE" "$COMMIT:refs/heads/gh-pages"
