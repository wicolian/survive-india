import { useMemo, useState } from "react";
import type { Lang, SceneInfo } from "../contract";
import { keep } from "../game/first";
import { useGame } from "../game/live";
import { htmlLang, languageName, t, UI_LANGS, uiLangs } from "../i18n";
import { byRoute, cityName } from "../parts/Board";

/** A first visit starts with two questions. The app changes to the language of the first answer at once. */
export function First({ scenes, onDone }: { scenes: SceneInfo[]; onDone: () => void }) {
  const { game, state } = useGame();
  // The Hindi front page has asked for the language already.
  const [spoken, setSpoken] = useState(() => new URLSearchParams(location.search).has("ui"));
  // One ride for each city. The other streets of a city are in the list of the next screen.
  const cities = useMemo(() => [...scenes].sort(byRoute).filter((s, i, all) => all.findIndex((o) => o.city === s.city) === i), [scenes]);
  const done = () => (keep("first", 1), onDone());
  return (
    <div className="first">
      <h1 key={String(spoken)} tabIndex={-1} ref={(h) => { if (spoken) h?.focus({ preventScroll: true }); }}>
        {t(spoken ? "first.city" : "first.speak")}
      </h1>
      <div className="picks" data-of={spoken ? "cities" : "languages"}>
        {spoken
          ? cities.map((s) => (
              <button key={s.id} type="button" onClick={() => (game.pick(s), done())}>
                <b>{cityName(s.city)}</b>
                <span>{languageName(s.lang, state.ui)}</span>
              </button>
            ))
          : uiLangs.map((l: Lang) => (
              <button key={l} type="button" onClick={() => void game.setUi(l).then(() => setSpoken(true))}>
                <b lang={htmlLang(l)}>{UI_LANGS[l]}</b>
                {l !== "en-IN" && <span>{languageName(l, "en-IN")}</span>}
              </button>
            ))}
      </div>
      <button type="button" className="link" onClick={done}>
        {t("first.skip")}
      </button>
    </div>
  );
}
