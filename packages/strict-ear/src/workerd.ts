// The entry for Cloudflare Workers. A Worker may not compile WebAssembly from bytes, so its bundler imports the module.
// @ts-expect-error: wrangler turns this import into a WebAssembly.Module.
import module from "../wasm/ear_bg.wasm";
import { loadWith } from "./core.js";

loadWith(async () => module as WebAssembly.Module);

export * from "./public.js";
