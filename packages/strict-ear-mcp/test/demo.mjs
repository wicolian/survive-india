// A real MCP client that asks the real Sarvam what a recording says: SARVAM_API_KEY=... npm run demo
// With EAR_ENDPOINT=<the URL of an ear> it asks that ear, and needs no key.
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";

const at = (path) => new URL(path, import.meta.url).pathname;
// The client gives the server only the settings that are named here.
const env = Object.fromEntries(["SARVAM_API_KEY", "EAR_ENDPOINT"].flatMap((k) => (process.env[k] ? [[k, process.env[k]]] : [])));
const client = new Client({ name: "demo", version: "1.0.0" });
await client.connect(new StdioClientTransport({ command: "node", args: [at("../dist/index.js")], env }));
console.log("tools:", (await client.listTools()).tools.map((t) => t.name).join(", "));

const calls = [
  ["ear_plan", { meant: "ನಮ್ಮ ಹಳ್ಳಿ ದೂರ", lang: "kn-IN" }],
  ["ear_rivals", { word: "ಹಳ್ಳಿ", lang: "kn-IN", most: 4 }],
  ["ear_check", { meant: "ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ", lang: "kn-IN", audio_path: at("../../strict-ear/examples/clips/lizard.wav") }],
];
for (const [name, args] of calls) {
  const r = await client.callTool({ name, arguments: args });
  console.log(`\n> ${name} ${JSON.stringify({ ...args, ...(args.audio_path && { audio_path: "lizard.wav" }) })}\n${r.content[0].text}`);
  if (r.isError) process.exitCode = 1;
  else if (name === "ear_check") console.log(`\nstructuredContent:\n${JSON.stringify({ ...r.structuredContent, words: r.structuredContent.words.filter((w) => w.slip) }, null, 2)}`);
}
await client.close();
