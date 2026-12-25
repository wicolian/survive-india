// Puts the WebAssembly module into a JS file (gzip, then base64), so that the package works in a browser, in Node and
// in every bundler with no asset setup. Cloudflare Workers cannot compile a module from bytes: they load ear_bg.wasm.
import { gzipSync } from "node:zlib";
import { readFileSync, writeFileSync } from "node:fs";

const at = (name) => new URL(`../wasm/${name}`, import.meta.url);
const packed = gzipSync(readFileSync(at("ear_bg.wasm")), { level: 9 }).toString("base64");
writeFileSync(at("inline.js"), `export default "${packed}";\n`);
writeFileSync(at("inline.d.ts"), "declare const packed: string;\nexport default packed;\n");
