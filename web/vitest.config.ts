import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
import { oneWord } from "./scripts/one-word.mjs";

// The tests do not build the pages of the site, so a page that is being written cannot stop them.
export default defineConfig({ plugins: [react()], define: oneWord });
