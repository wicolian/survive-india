#!/bin/sh
# Checks the pairs of one or more languages, one after the other: sh content/tools/run.sh hi-IN ta-IN
SARVAM_API_KEY="${SARVAM_API_KEY:-$(sed -n 's/^SARVAM_API_KEY=//p' "$HOME/.config/sarvam.env" | tr -d "\"'\r")}"
export SARVAM_API_KEY
cd "$(dirname "$0")/../.." || exit 1
for lang in "$@"; do node content/tools/check-pairs.mjs "$lang" > "content/cache/run-$lang.log" 2>&1; done
