// Prints one hash of the Rust code that the WebAssembly module is made from.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";

const root = new URL("../../../", import.meta.url);

export function sources() {
  const hash = createHash("sha256");
  for (const dir of ["crates/ear/src/", "crates/ear-wasm/src/"]) {
    for (const name of readdirSync(new URL(dir, root)).sort()) {
      hash.update(name).update("\0").update(readFileSync(new URL(dir + name, root))).update("\0");
    }
  }
  return hash.digest("hex");
}

if (process.argv[1] === new URL(import.meta.url).pathname) console.log(sources());
