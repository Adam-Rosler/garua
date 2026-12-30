#!/usr/bin/env bash
# Make a new repository with the open map only: no shared Git objects, history or remote.
#   bash tools/open/without-survey.sh <new folder> [commit title]
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
target=${1:?Give a new sibling directory as the output}
title=${2:-Start GARÚA with the open map}
case "$(realpath -m "$target")/" in "$(pwd)/"*) echo "Choose a directory outside this checkout." >&2; exit 1;; esac
test -z "$(git status --porcelain --untracked-files=no)" || { echo "Commit or stash tracked changes first." >&2; exit 1; }
git ls-tree -d --name-only HEAD:maps | grep -qx open
git ls-tree -d --name-only HEAD:maps | grep -qx municipal || { echo "This copy already has the open map only." >&2; exit 1; }
author=$(git show -s --format=%an HEAD)
mail=$(git show -s --format=%ae HEAD)
mkdir "$target"
target=$(cd "$target" && pwd)
git archive HEAD -- . ':(exclude)maps/municipal' | tar -xf - -C "$target"
test ! -e "$target/maps/municipal"
cd "$target"
node tools/open/open-map.mjs
git init -q -b main
git add -A
git -c user.name="$author" -c user.email="$mail" commit -qm "$title"
test "$(git rev-list --all --count)" = 1
if git rev-list --objects --all | grep ' maps/municipal' > /dev/null; then exit 1; fi
echo "Created $target. Run npm ci there. The original repository and its remotes are unchanged."
