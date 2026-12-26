/** The mock speaks English. This puts the real words of `content/scenes` in its answers, in the language of the player,
 *  so that a screen without a server has the same length of text as the real one. */
import again from "../../../content/again/meanings.json";
import type { Transport } from "./transport";

type Words = Record<string, string>;
interface SceneFile {
  id: string;
  strings: Record<string, Words>;
}

const files = import.meta.glob<{ default: SceneFile }>("../../../content/scenes/*.json");

/** Lines of the mock that the scenes do not have, and a line of the scenes with the same job. */
const NEAR: Words = {
  "My village is very far": "My village is very far, this town is new to me",
  "Hello, come! Where are you from?": "Hello, come, come! New in town?",
  "A lizard? Where is the lizard?!": "A lizard?! There is no seat for a lizard in my auto!",
  "I need to go to Majestic from here": "Brother, I need to go to Majestic",
  "Leave it, I am going": "It will not work, I am going. Take care",
};

export async function inWordsOf(net: Transport, ui: () => string): Promise<Transport> {
  const scenes = (await Promise.all(Object.values(files).map((f) => f()))).map((m) => m.default);
  const lines = new Map<string, Words>();
  const collect = (o: unknown): void => {
    if (!o || typeof o !== "object") return;
    const en = (o as Words)["en-IN"];
    if (typeof en === "string") lines.set(en, o as Words);
    Object.values(o).forEach(collect);
  };
  scenes.forEach(collect);
  for (const [en, words] of Object.entries(again.texts)) lines.set(en, words);

  const mine = (o: unknown): unknown => {
    if (typeof o === "string") return lines.get(NEAR[o] ?? o)?.[ui()] ?? o;
    if (Array.isArray(o)) return o.map(mine);
    if (!o || typeof o !== "object" || o instanceof Blob) return o;
    const own = scenes.find((s) => s.id === (o as { id?: string }).id)?.strings[ui()] ?? {};
    return { ...Object.fromEntries(Object.entries(o).map(([k, v]) => [k, mine(v)])), ...own };
  };
  return Object.fromEntries(
    // The phrases of the 12 ear-only languages have English meanings on the real server too.
    Object.entries(net).map(([name, call]) => name.startsWith("phrase") ? [name, call] : [name, async (...a: unknown[]) => mine(await (call as (...a: unknown[]) => unknown)(...a))]),
  ) as unknown as Transport;
}
