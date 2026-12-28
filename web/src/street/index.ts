// The door to the 3D street. `createStreet` answers at once; the scene is built behind it.
import type { CreateStreet, NpcState, StreetLook } from "./api";
import { openStage, type Stage } from "./stage";

export type { CreateStreet, NpcState, StreetHandle, StreetLook, StreetOptions } from "./api";

export const createStreet: CreateStreet = (canvas, opts = {}) => {
  let stage: Stage | null = null;
  let gone = false, off = false, paused = false, sound = false;
  // What the app asked for before the scene was there.
  let npc: NpcState = "idle", prop: string | null = null, fare: number | null = null, look: StreetLook = "dusk", scene = "";
  let after: (() => void) | null = null;
  let cover: { bottom?: number; right?: number } | null = null;

  const fail = (why: unknown) => {
    off = true;
    console.warn("street: no 3D on this device.", why);
    canvas.dispatchEvent(new CustomEvent("street:quality", { detail: "off" }));
    try { stage?.dispose(); } catch { /* the graphics device is already gone */ }
    stage = null;
  };

  const ready = openStage(canvas, opts, fail, () => scene).then(async (s) => {
    if (gone) return s.dispose();
    stage = s;
    s.frame(cover);
    if (look !== "dusk") s.look(look);
    if (scene) s.setScene(scene); // it may have changed while the first one was built
    s.npc(npc, true);
    s.fare(fare);
    if (prop) s.prop(prop);
    if (after) s.after(after);
    if (sound) s.sound(true);
    if (paused) s.pause();
    await s.firstFrame;
  }).catch(fail);

  return {
    ready,
    setScene(id) { scene = id; stage?.setScene(id); },
    npc(state) { npc = state; stage?.npc(state); },
    calmed() { if (npc === "angry") npc = "idle"; stage?.calmed(); },
    warm() { stage?.warm(); },
    nod(kind) { stage?.nod(kind); },
    mouth(level) { stage?.mouth(level); },
    prop(kind) { prop = kind; stage?.prop(kind); },
    big(kind, mood) { stage?.big(kind, mood); },
    prepareBig(kinds) { return stage ? stage.prepareBig(kinds) : Promise.resolve(); },
    after(paint) { after = paint; stage?.after(paint); },
    fare(amount) { fare = amount; stage?.fare(amount); },
    pause() { paused = true; stage?.pause(); },
    resume() { paused = false; stage?.resume(); },
    sound(on) { sound = on; stage?.sound(on); },
    stream() { return stage?.stream() ?? null; },
    look(name) { look = name; stage?.look(name); },
    win() { return stage ? stage.win() : Promise.resolve(); },
    dance(song) { stage?.dance(song); },
    frame(c) { cover = c; stage?.frame(c); },
    dispose() { gone = true; stage?.dispose(); stage = null; },
    get quality() { return off ? "off" : (stage?.quality ?? (opts.quality === "low" ? "low" : "high")); },
  };
};
