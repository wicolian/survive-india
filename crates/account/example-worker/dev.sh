#!/usr/bin/env bash
# Runs the example Worker on http://localhost:8895 with an empty local D1. No key, no network, no cost.
# Open it as localhost: a passkey does not work on 127.0.0.1.
set -euo pipefail
cd "$(dirname "$0")"
export CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-$PWD/target}" WRANGLER_SEND_METRICS=false
wrangler="npx --yes wrangler@4.177.0"
rm -rf .wrangler/state
# The page is the real client of web/src/account/api, in one file.
../../../web/node_modules/.bin/rolldown ../../../web/src/account/api/index.ts --format esm --file page/client.js --log-level warn
$wrangler d1 migrations apply account-example --local
exec $wrangler dev --port 8895 --inspector-port 8896 --var "ACCOUNT_SECRET:$(openssl rand -hex 32)"
