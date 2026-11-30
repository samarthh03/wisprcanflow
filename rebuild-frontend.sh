#!/bin/sh
# Rebuilds the production frontend (frontend/out) after editing files in frontend/src.
# Needs Node 22+ and an internet connection the first time (npm ci). The old build is kept
# in frontend/out.backup and restored automatically if the build fails.
set -e
cd "$(dirname "$0")/frontend"
[ -d node_modules ] || npm ci
rm -rf out.backup
[ -d out ] && cp -R out out.backup
if npm run build; then
  rm -rf out.backup
  echo "Frontend rebuilt. Restart python run_local.py and hard refresh the browser (Ctrl+Shift+R)."
else
  echo "Build failed. Restoring the previous build."
  rm -rf out
  [ -d out.backup ] && mv out.backup out
  exit 1
fi
