#!/usr/bin/env bash
# Tests, builds and deploys what is in this folder to the public address.
set -euo pipefail
cd "$(dirname "$0")/.."
npm test > /tmp/last-mile-tests.log 2>&1 || { grep -E '^not ok|error:' /tmp/last-mile-tests.log; exit 1; }
npm run -s build
vercel deploy --prebuilt --prod --yes 2>&1 | grep -iE 'error|production' | head -3
git push -q 2>&1 | grep -v '^remote' || true
echo "deployed $(git rev-parse --short HEAD)"
