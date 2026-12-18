#!/usr/bin/env bash
# Push this scan's commits (saved history, and the page when it was built) to main.
#
# Usually a plain rebase and push. If main moved while the scan ran and the rebase stops on
# the encrypted history file (two binary versions cannot be rebased), merge instead: take
# main as it is now, unpack its history over this scan's .cache (the newer health record and
# last good pulls win, files only one side has are kept), save it again, rebuild and check the page, commit
# and push. Nothing collected by either scan is lost.
#
# Usage: scripts/publish.sh <page-built: yes|no>
set -u
page="${1:-no}"
stamp() { date -u '+%F %H:%M'; }

for i in 1 2 3; do
  if git pull -q --rebase --autostash origin main; then
    git push -q origin HEAD:main && { echo "publish: pushed"; exit 0; }
  else
    echo "::warning::main moved during the scan; merging its saved history into this scan's"
    git rebase --abort >/dev/null 2>&1 || true
    git fetch -q origin main || { sleep $((i * 10)); continue; }
    git reset -q --hard origin/main
    node scripts/state.mjs unpack || exit 3
    node scripts/state.mjs pack || exit 3
    git add state/cache.enc
    git commit -q -m "Save collector history $(stamp) UTC" || echo "history unchanged"
    if [ "$page" = "yes" ]; then
      node scripts/build.mjs || exit 1
      node scripts/verify-page.mjs --min "${VERIFY_MIN:-200}" || { git checkout -- docs/; exit 1; }
      git add docs/
      git commit -q -m "Refresh data $(stamp) UTC" || echo "page unchanged"
    fi
    git push -q origin HEAD:main && { echo "publish: merged and pushed"; exit 0; }
  fi
  sleep $((i * 10))
done
echo "::error::Could not push after 3 tries"
exit 1
