// Fails when the site and the files that it shows are out of step: node src/site/make/check.mjs
// Run it before you push a change of docs/ear, numbers.json or a page. A normal build only warns.
import { createServer } from "vite";

const vite = await createServer({ configFile: false, logLevel: "error", server: { middlewareMode: true }, appType: "custom", optimizeDeps: { noDiscovery: true } });
const { gaps } = await vite.ssrLoadModule("/src/site/make/plugin.mjs");
const list = gaps();
await vite.close();
for (const line of list) console.error(line);
console.log(list.length ? `${list.length} out of step` : "The site and its sources agree.");
process.exit(list.length ? 1 : 0);
