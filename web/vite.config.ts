import { globSync } from "node:fs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

/** Every folder with an index.html is a page. A new page needs no change here. */
const pages = globSync(["index.html", "street.html", "!(node_modules|dist|public|src|scripts)/**/index.html"], { cwd: import.meta.dirname });

export default defineConfig({
  plugins: [react()],
  appType: "mpa",
  build: { target: "es2022", sourcemap: false, rolldownOptions: { input: pages.map((p) => `${import.meta.dirname}/${p}`) } },
  server: { host: "127.0.0.1" },
});
