#!/usr/bin/env bash
# Runs the Worker on this machine: crates/edge/dev.sh mock|real [port] [more options for wrangler dev]
#   mock  a stand-in for Sarvam on port+1. No key and no cost.
#   real  the real Sarvam, with SARVAM_API_KEY from .dev.vars. It costs money.
set -euo pipefail
cd "$(dirname "$0")/../.."
mode=${1:-mock}
port=${2:-8820}
# STATE=<folder> starts with an empty database and an empty purse.
state=${STATE:-.wrangler/$mode}
export CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-$PWD/target-edge}"
mkdir -p web/dist
vars=()
if [ "$mode" = mock ]; then
  cargo build -q -p sarvam --features native,mock --bin sarvam-mock
  "$CARGO_TARGET_DIR/debug/sarvam-mock" $((port + 1)) &
  trap 'kill %1' EXIT
  vars=(--var "SARVAM_BASE:http://127.0.0.1:$((port + 1))")
elif ! grep -q '^SARVAM_API_KEY=' .dev.vars 2>/dev/null; then
  echo "Put SARVAM_API_KEY=... in .dev.vars first" >&2
  exit 1
fi
# The sign-in works on http://localhost:<port>, and not on 127.0.0.1.
vars+=(--var "RP_ID:localhost" --var "ORIGIN:http://localhost:$port" --var "ACCOUNT_SECRET:only-for-this-machine-only-for-this-machine")
CI=1 npx --yes wrangler@4.177.0 d1 migrations apply survive-india --local --persist-to "$state" >/dev/null
npx --yes wrangler@4.177.0 dev --port "$port" --inspector-port $((port + 2)) --persist-to "$state" "${vars[@]}" "${@:3}"
