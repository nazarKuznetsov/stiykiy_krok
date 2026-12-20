#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(git rev-parse --show-toplevel)"
commit=$(git rev-parse HEAD)
[[ $(git branch --show-current) == main && -z $(git status --porcelain -- site functions tools .github package.json package-lock.json) ]] || {
  echo "Deploy from a clean main branch." >&2
  exit 1
}
if [[ -n ${GITHUB_ACTIONS:-} && -z ${CLOUDFLARE_API_TOKEN:-} ]]; then
  echo "::error::Set CLOUDFLARE_API_TOKEN in the production environment and rerun this job."
  exit 1
fi
export WRANGLER_SEND_METRICS=false WRANGLER_HIDE_BANNER=true
root=$PWD
wrangler="$root/node_modules/.bin/wrangler"
mkdir -p .scratch
release=$(mktemp -d .scratch/release-XXXXXXXX)
git archive "$commit" site functions | tar -xf - -C "$release"
printf '%s\n' "$commit" > "$release/site/revision.txt"
(
  cd "$release"
  "$wrangler" pages download config stiikyi-krok
  python3 "$root/tools/check-pages.py"
  "$wrangler" pages deploy site --project-name=stiikyi-krok --branch=main \
    --commit-hash="$commit" --commit-message="Publish $commit" --commit-dirty=false
)
node tools/check-live.mjs
