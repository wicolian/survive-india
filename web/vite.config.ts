import { globSync } from "node:fs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { dares } from "./scripts/dares.mjs";
import { oneWord } from "./scripts/one-word.mjs";
import { site, unfinished } from "./src/site/make/plugin.mjs";

/** Every folder with an index.html is a page. A new page needs no change here. The result of the rematch is a page when there is one. */
const pages = globSync(["index.html", "street.html", "!(node_modules|dist|public|src|scripts)/**/index.html"], { cwd: import.meta.dirname }).filter((p) => !unfinished(p));

export default defineConfig({
  plugins: [react(), site()],
  define: { ...oneWord, ...dares },
  appType: "mpa",
  build: { target: "es2022", sourcemap: false, rolldownOptions: { input: pages.map((p) => `${import.meta.dirname}/${p}`) } },
  server: { host: "127.0.0.1" },
});
