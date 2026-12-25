#!/bin/sh
# Builds the ear from one commit, away from the shared checkout, so that a test never mixes two versions.
#   ./build_ear.sh            the newest commit that touched crates/ear
#   ./build_ear.sh 1a2b3c4    that commit
set -e
cd "$(dirname "$0")/../.."
REV=$(git rev-parse --short "${1:-$(git log -1 --format=%h -- crates/ear)}")
SRC=lab/human/cache/earsrc/$REV
mkdir -p "$SRC"
git archive "$REV" crates/ear | tar -x -C "$SRC"
T="$SRC/crates/ear/Cargo.toml"
sed -i.bak 's/^edition.workspace = true/edition = "2021"/;s/^license.workspace = true/license = "MIT"/;/^repository.workspace/d' "$T"
printf '\n[workspace]\n' >> "$T"
CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-target-proof}" cargo build -q --release --manifest-path "$T" --example ear_jsonl
mkdir -p lab/human/cache/bin
cp "${CARGO_TARGET_DIR:-target-proof}/release/examples/ear_jsonl" "lab/human/cache/bin/ear-$REV"
echo "$REV" > lab/human/EAR_VERSION
echo "ear $REV: lab/human/cache/bin/ear-$REV"
