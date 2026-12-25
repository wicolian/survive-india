// Which things can each scene hear? Reads the scenes and what the ear said about them, writes heard.json.
// Run it after a change in content/: node web/src/street/heard.mjs
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const content = new URL("../../../content/", import.meta.url);
const read = (path) => JSON.parse(readFileSync(new URL(path, content), "utf8"));

/** The slips that the ear can call come first: they are built first. The others can only be a joke or a word card. */
export function heard() {
  const ear = read("tools/ear.json"), out = {};
  for (const file of readdirSync(new URL("scenes/", content)).filter((f) => f.endsWith(".json")).sort()) {
    const { id, traps } = read(`scenes/${file}`);
    const live = (t) => ear[id]?.[`${t.meant}/${t.heard}`]?.ear === true;
    out[id] = [...new Set([...traps.filter(live), ...traps.filter((t) => !live(t))].map((t) => t.prop))];
  }
  return out;
}

if (process.argv[1] === import.meta.filename)
  writeFileSync(new URL("heard.json", import.meta.url), `{\n${Object.entries(heard()).map(([id, list]) => `  ${JSON.stringify(id)}: ${JSON.stringify(list)}`).join(",\n")}\n}\n`);
