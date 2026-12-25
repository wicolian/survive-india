import { useEffect, useRef } from "react";
import type { Lang, SceneInfo } from "../contract";
import { useGame } from "../game/live";
import { htmlLang, t, UI_LANGS, uiLangs } from "../i18n";
import { openPage } from "../pages";
import { Board } from "../parts/Board";
import { Icon } from "../parts/Icon";
import { TroubleCard } from "../parts/TroubleCard";

const languageName = (lang: Lang, ui: Lang) => {
  try {
    return new Intl.DisplayNames([htmlLang(ui)], { type: "language" }).of(htmlLang(lang)) ?? UI_LANGS[lang];
  } catch {
    return UI_LANGS[lang];
  }
};

export function Start() {
  const { game, state } = useGame();
  const { scenes, scene, ui, trouble, sounds } = state;
  return (
    <>
      <header className="top on-street">
        <p className="wordmark">{t("app.name")}</p>
        <label className="chip picker">
          <Icon name="globe" size={18} />
          <span className="sr">{t("start.language")}</span>
          <select value={ui} onChange={(e) => void game.setUi(e.target.value as Lang)}>
            {uiLangs.map((l) => (
              <option key={l} value={l}>
                {UI_LANGS[l]}
              </option>
            ))}
          </select>
          <Icon name="down" size={16} />
        </label>
      </header>
      <section className="sheet start">
        <div className="sheet-body">
          <h1>{t("start.title")}</h1>
          {trouble ? (
            <TroubleCard trouble={trouble} />
          ) : (
            <>
              <p className="lead">
                {scene ? t("start.job", { goal: scene.goal, language: languageName(scene.lang, ui) }) : t("start.loading")}
              </p>
              {scenes ? <Cities scenes={scenes} now={scene} onPick={game.pick} /> : <span className="board ghost" />}
            </>
          )}
        </div>
        {!trouble && (
          <div className="dock stack">
            <button type="button" className="btn main wide" disabled={!scene} onClick={game.go}>
              {t("start.go")}
            </button>
            <div className={sounds.length > 0 ? "pair" : "stack"}>
              <button type="button" className="link" onClick={() => openPage("ear")}>
                {t("start.how")}
              </button>
              {sounds.length > 0 && (
                <button type="button" className="link" onClick={() => openPage("sounds")}>
                  {t("start.sounds", { n: sounds.length })}
                </button>
              )}
            </div>
          </div>
        )}
      </section>
    </>
  );
}

/** Name boards you pass on a bus. The one in the middle is the city, and the street behind it changes with it. */
function Cities({ scenes, now, onPick }: { scenes: SceneInfo[]; now: SceneInfo | null; onPick: (s: SceneInfo) => void }) {
  const rail = useRef<HTMLDivElement>(null);
  const at = Math.max(0, scenes.findIndex((s) => s.id === now?.id));
  const go = (i: number, behavior: ScrollBehavior = "smooth") => {
    const el = rail.current?.children[i] as HTMLElement | undefined;
    const box = rail.current;
    if (el && box) box.scrollTo({ left: el.offsetLeft - (box.clientWidth - el.clientWidth) / 2, behavior });
  };

  // Come back to the city of last time.
  const first = useRef(at);
  useEffect(() => go(first.current, "instant"), []);

  // The board that comes to rest in the middle is the choice.
  useEffect(() => {
    const box = rail.current;
    if (!box) return;
    let timer = 0;
    const rest = () => {
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        const middle = box.scrollLeft + box.clientWidth / 2;
        const far = [...box.children].map((c) => Math.abs((c as HTMLElement).offsetLeft + c.clientWidth / 2 - middle));
        const hit = scenes[far.indexOf(Math.min(...far))];
        if (hit && hit.id !== now?.id) onPick(hit);
      }, 90);
    };
    box.addEventListener("scroll", rest, { passive: true });
    return () => {
      clearTimeout(timer);
      box.removeEventListener("scroll", rest);
    };
  }, [scenes, now, onPick]);

  const step = (by: number) => {
    const i = Math.min(scenes.length - 1, Math.max(0, at + by));
    onPick(scenes[i]!);
    go(i);
    (rail.current?.children[i] as HTMLElement | undefined)?.focus({ preventScroll: true });
  };

  return (
    <div
      ref={rail}
      className="cities"
      role="radiogroup"
      aria-label={t("start.city")}
      data-one={scenes.length === 1 || undefined}
      onKeyDown={(e) => {
        const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        if (!by) return;
        e.preventDefault();
        step(by);
      }}
    >
      {scenes.map((s, i) => (
        <button
          key={s.id}
          type="button"
          role="radio"
          aria-checked={i === at}
          tabIndex={i === at ? 0 : -1}
          onClick={() => {
            onPick(s);
            go(i);
          }}
        >
          <Board city={s.city} lang={s.lang} />
          <span className="city-place">
            {s.place}
            <br />
            {t("start.meet", { who: s.npc.name, role: s.npc.role })}
          </span>
        </button>
      ))}
    </div>
  );
}
