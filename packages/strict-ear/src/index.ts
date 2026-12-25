// The entry for browsers, Node, Deno, Bun and bundlers. The WebAssembly module travels inside the JS.
import packed from "../wasm/inline.js";
import { loadWith } from "./core.js";

loadWith(async () => {
  const bytes = Uint8Array.from(atob(packed), (c) => c.charCodeAt(0));
  const wasm = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return WebAssembly.compile(await new Response(wasm).arrayBuffer());
});

export * from "./public.js";
