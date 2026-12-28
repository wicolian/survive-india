import { describe, expect, it, vi } from "vitest";
import type { Played, PlayOptions, Speaker } from "../audio/speaker";
import { hitAt, sing, type Show, type SongSheet } from "./song";

interface Scene { lines: Record<string, { text: string }[]>; hints: { text: string }[] }
const named = <T,>(files: Record<string, unknown>) => Object.fromEntries(Object.entries(files).map(([path, file]) => [path.split("/").pop()!.replace(/\.\w+$/, ""), file as T]));
const contents = named<Scene>(import.meta.glob("../../../content/scenes/*.json", { eager: true, import: "default" }));
const sheets = named<string>(import.meta.glob("../../public/songs/*.json", { eager: true, import: "default", query: "?raw" }));
const sounds = named<string>(import.meta.glob("../../public/songs/*.mp3", { eager: true, import: "default", query: "?url&inline" }));
const scenes = Object.keys(contents);
const sheetOf = (scene: string) => JSON.parse(sheets[scene]!) as SongSheet;
const letters = (text: string) => text.replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
/** Chennai sings the refrain of our own Tamil song. */
const OWN: Record<string, string[]> = { "chennai-auto": ["காலையில காளை மேல", "மழையில மலை ஏறி"] };

describe("the songs", () => {
  it.each(scenes)("%s sings words that its character already says, and no price", (scene: string) => {
    const { lines, hints } = contents[scene]!, sheet = sheetOf(scene);
    const said = [...[...Object.values(lines).flat(), ...hints].map((l) => l.text), ...(OWN[scene] ?? [])].map((text) => ` ${letters(text)} `);
    expect(sheet.lines).toHaveLength(4);
    for (const line of sheet.lines) {
      expect(said.some((s) => s.includes(` ${letters(line.text)} `)), line.text).toBe(true);
      expect(line.text).not.toMatch(/\p{Nd}/u);
    }
  });

  it.each(scenes)("%s is a small file, and each word has its moment", (scene: string) => {
    const sheet = sheetOf(scene), sound = sounds[scene]!.split(",")[1]!;
    expect(sound.length * 0.75).toBeGreaterThan(50_000);
    expect(sound.length * 0.75).toBeLessThan(120_000);
    const at = sheet.lines.flatMap((l) => l.at);
    expect(at).toEqual([...at].sort((a, b) => a - b));
    for (const l of sheet.lines) {
      expect(l.at).toHaveLength(l.text.split(" ").length);
      expect(l.at).toHaveLength(l.roman.split(" ").length);
      expect(Object.keys(l.meaning)).toHaveLength(11);
    }
    expect(at.at(-1)!).toBeLessThan(hitAt(sheet));
    expect(hitAt(sheet)).toBeLessThan(sheet.long);
  });
});

describe("a song on the street", () => {
  const film = new File(["film"], "survive-india.mp4", { type: "video/mp4" });
  const ready = { sheet: sheetOf("bengaluru-auto"), sound: new Blob(["song"]) };
  function open() {
    vi.stubGlobal("document", Object.assign(new EventTarget(), { hidden: false }));
    let end: (how: Played) => void = () => {};
    const speaker = {
      play: (_: string | Blob, o?: PlayOptions) => { o?.onStart?.(); return new Promise<Played>((r) => { end = r; }); },
      stop: () => end("stopped"),
    } as unknown as Speaker;
    const reel = { stop: vi.fn(async () => film), drop: vi.fn() }, dance = vi.fn();
    const show: Show = { mouth: () => {}, dance, film: () => reel };
    return { speaker, show, reel, dance, played: () => end("played") };
  }

  it("ends at once with a tap: he stops, and there is no film of half a song", async () => {
    const s = open(), over = sing(s.speaker, ready, s.show);
    expect(s.dance).toHaveBeenLastCalledWith(expect.objectContaining({ bpm: 125 }));
    s.speaker.stop();
    await over;
    expect(s.dance).toHaveBeenLastCalledWith(null);
    expect(s.reel.drop).toHaveBeenCalled();
    expect(s.reel.stop).not.toHaveBeenCalled();
  });

  it("ends when the player leaves the page", async () => {
    const s = open(), over = sing(s.speaker, ready, s.show);
    Object.assign(document, { hidden: true });
    document.dispatchEvent(new Event("visibilitychange"));
    await over;
    expect(s.dance).toHaveBeenLastCalledWith(null);
  });
});
