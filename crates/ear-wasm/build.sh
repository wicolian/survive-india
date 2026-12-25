#!/usr/bin/env bash
# Builds strict-ear to WebAssembly, twice:
# - packages/strict-ear/wasm: for the browser, Node and Cloudflare Workers. Each entry of the package loads the same
#   module in its own way.
# - packages/strict-ear-py/strict_ear/ear.wasm: three plain exports and no imports, for any other runtime.
#
#   crates/ear-wasm/build.sh
#
# Needs the target wasm32-unknown-unknown, and wasm-bindgen in the version of Cargo.lock
# (set WASM_BINDGEN to its path when it is not the one on the PATH). Uses wasm-opt when it finds one (WASM_OPT).
set -euo pipefail
cd "$(dirname "$0")/../.."
out=packages/strict-ear/wasm
target=${CARGO_TARGET_DIR:-target}
want=$(sed -n '/^name = "wasm-bindgen"$/{n;s/version = "\(.*\)"/\1/p}' Cargo.lock)
worker=$(ls -d "$HOME/.cache/worker-build/wasm-bindgen-"*"-$want" 2>/dev/null | head -1 || true)
for bindgen in "${WASM_BINDGEN:-}" wasm-bindgen "$worker/wasm-bindgen"; do
  [ -n "$bindgen" ] && [ "$("$bindgen" --version 2>/dev/null)" = "wasm-bindgen $want" ] && break
  bindgen=
done
[ -n "$bindgen" ] || { echo "wasm-bindgen $want is needed: cargo install wasm-bindgen-cli --version $want" >&2; exit 1; }
opt=${WASM_OPT:-$(command -v wasm-opt || ls "$HOME"/.cache/worker-build/wasm-opt-*/bin/wasm-opt 2>/dev/null | head -1 || true)}

cargo build -q -p ear-wasm --release --target wasm32-unknown-unknown
"$bindgen" --target web --out-dir "$out" --out-name ear "$target/wasm32-unknown-unknown/release/ear_wasm.wasm"
# Only what Rust uses. With --all-features, wasm-opt writes imports that no engine of today can read.
features="--enable-bulk-memory --enable-reference-types --enable-multivalue --enable-mutable-globals --enable-sign-ext --enable-nontrapping-float-to-int"
[ -z "$opt" ] || "$opt" -Oz $features "$out/ear_bg.wasm" -o "$out/ear_bg.wasm"
# The package always hands the module over. Without this line, a bundler would ship the file a second time.
sed -i.bak "s|module_or_path = new URL('ear_bg.wasm', import.meta.url);|throw new Error('strict-ear: no WebAssembly module was given');|" "$out/ear.js"
rm "$out/ear.js.bak"
! grep -q 'import.meta' "$out/ear.js" || { echo "wasm-bindgen changed its output: fix the sed line above" >&2; exit 1; }

plain=packages/strict-ear-py/strict_ear/ear.wasm
cargo build -q -p ear-wasm --release --target wasm32-unknown-unknown --no-default-features --target-dir "$target/plain"
cp "$target/plain/wasm32-unknown-unknown/release/ear_wasm.wasm" "$plain"
[ -z "$opt" ] || "$opt" -Oz $features "$plain" -o "$plain"

# So that a test can tell when the modules are older than the Rust code.
node packages/strict-ear/scripts/sources.mjs | tee "$out/sources.txt" > "${plain%.wasm}.sources.txt"

for file in "$out/ear_bg.wasm" "$plain"; do
  size=$(gzip -9 -c "$file" | wc -c)
  echo "$file: $(wc -c < "$file") bytes, $size bytes with gzip"
  [ "$size" -lt 400000 ] || { echo "over the limit of 400,000 bytes with gzip" >&2; exit 1; }
done
