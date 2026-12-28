import { openContext } from "../audio/chime";
import { showsScript, type Game, type State } from "./store";
import { loadSong, sing, type SongSheet } from "./song";
import { htmlLang, t } from "../i18n";
import { street } from "../stage/street";

let camera: typeof import("../stage/film") | null = null;
/** Gets the song and the code that films it. A player who never wins loads neither. */
export function loadShow(scene: string): void {
  loadSong(scene);
  if (!camera) void import("../stage/film").then((m) => { camera = m; }, () => { /* then it is a song without a film */ });
}

/** The words of the song as this player reads them: in the letters of the city or in Roman, and what they mean. */
export const songWords = (sheet: SongSheet, state: Pick<State, "script" | "ui">, lang: string) =>
  sheet.lines.map((l) => {
    const own = showsScript(state, lang as State["ui"]);
    return { words: (own ? l.text : l.roman).split(" "), means: state.ui === lang ? "" : (l.meaning[state.ui] ?? "").replace(/^./u, (c) => c.toUpperCase()), lang: own ? htmlLang(lang as State["ui"]) : "" };
  });

export const savedText = (kept: number) => (kept > 0 ? t("won.saving", { amount: kept }) : t("won.there"));

/** The song on the street: he dances, and the phone films it when it can. */
export function startShow(game: Game, song: Parameters<typeof sing>[1]): void {
  const s = game.get(), scene = s.scene!, paid = s.turn!.receipt?.paid ?? 0;
  void sing(game.speaker, song, {
    mouth: street.mouth,
    dance: street.dance,
    film(now) {
      const ctx = openContext(), canvas = street.camera();
      // A computer voice won this ride, so there is no film that says the player did.
      if (!camera || !ctx || !canvas || s.computer) return null;
      const film = camera.filmOf(canvas, now, { lines: songWords(now.sheet, s, scene.lang), was: s.firstQuote, paid, saved: savedText(s.firstQuote - paid), name: t("app.name") }, ctx);
      if (!film) return null;
      // A phone shows 60 pictures in a second and the film takes 30.
      let last = 0;
      street.after(() => { const ms = performance.now(); if (ms - last < 30) return; last = ms; film.paint(); });
      return {
        async stop() {
          // The street makes room for the bill now. The film ends on his last pose, while the sound of it runs out.
          street.after(null);
          const pose = setInterval(film.hold, 33);
          try {
            await new Promise((r) => setTimeout(r, 350));
            return await film.tape.stop();
          } finally { clearInterval(pose); }
        },
        drop() { street.after(null); film.tape.drop(); },
      };
    },
  });
}
