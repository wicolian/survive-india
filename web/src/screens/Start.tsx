import { useEffect, useMemo, useRef } from "react";
import type { Lang, SceneInfo } from "../contract";
import { useGame } from "../game/live";
import { EAR_ONLY, EAR_ONLY_LANGS, isEarOnly } from "../gentle/languages";
import { htmlLang, languageName, t, UI_LANGS, uiLangs } from "../i18n";
import { openPage } from "../pages";
import { Board, byRoute, LETTERS } from "../parts/Board";
import { EarRule } from "../parts/EarRule";
import { Icon, type IconName } from "../parts/Icon";
import { TroubleCard } from "../parts/TroubleCard";

export function Start() {
  const { game, state } = useGame();
  const { scenes, scene, ui, trouble, sounds } = state;

  // The boards use small fonts. The ride needs the full font of its city, so it comes while the person reads.
  const lang = scene?.lang;
  useEffect(() => {
    if (!lang || lang === "en-IN") return;
    const timer = setTimeout(() => void document.fonts.load("1em Street", LETTERS[lang]).catch(() => {}), 1500);
    return () => clearTimeout(timer);
  }, [lang]);

  return (
    <>
      <header className="top on-street">
        <p className="wordmark">{t("app.name")}</p>
        <label className="chip picker">
          <Icon name="globe" size={18} />
          <span className="sr">{t("start.language")}</span>
          <select value={ui} onChange={({ target: { value } }) => (isEarOnly(value) ? openPage("gentle", value) : void game.setUi(value as Lang))}>
            {uiLangs.map((l) => (
              <option key={l} value={l}>
                {UI_LANGS[l]}
              </option>
            ))}
            {/* These open their own page. The app stays in the language of the reader. */}
            <optgroup label={t("gentle.group")}>
              {EAR_ONLY_LANGS.map((l) => (
                <option key={l} value={l}>
                  {EAR_ONLY[l].own}
                </option>
              ))}
            </optgroup>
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
              {scene && <EarRule lang={scene.lang} />}
            </>
          )}
        </div>
        {!trouble && (
          <div className="dock stack">
            <button type="button" className="btn main wide" disabled={!scene} onClick={game.go}>
              {t("start.go")}
            </button>
            <div className="links">
              <button type="button" className="btn" onClick={() => openPage("say")}>
                <Icon name="voice" size={20} />
                {t("start.say")}
              </button>
              <More sounds={sounds.length} />
            </div>
          </div>
        )}
      </section>
    </>
  );
}

/** Everything beside the ride, behind one word. */
function More({ sounds }: { sounds: number }) {
  const sheet = useRef<HTMLDialogElement>(null);
  const row = (page: "call" | "sign" | "ear" | "gentle" | "sounds", icon: IconName, name: string, about?: string) => (
    <button type="button" onClick={() => (sheet.current?.close(), openPage(page))}>
      <Icon name={icon} />
      <span>
        <b>{name}</b>
        {about && <small>{about}</small>}
      </span>
    </button>
  );
  return (
    <>
      <button type="button" className="btn" aria-haspopup="dialog" onClick={() => sheet.current?.showModal()}>
        <Icon name="grid" size={20} />
        {t("start.more")}
      </button>
      <dialog ref={sheet} className="more" aria-label={t("start.more")} onClick={(e) => e.target === e.currentTarget && sheet.current?.close()}>
        <div>
          {row("call", "phone", t("more.call"), t("more.callHow"))}
          {row("sign", "camera", t("start.sign"), t("more.sign"))}
          {row("ear", "ear", t("start.how"), t("more.ear"))}
          {row("gentle", "globe", t("more.gentle"), t("more.gentleHow"))}
          {sounds > 0 && row("sounds", "check", t("more.sounds"), t("start.sounds", { n: sounds }))}
          <button type="button" className="btn wide" onClick={() => sheet.current?.close()}>
            {t("street.cancel")}
          </button>
        </div>
      </dialog>
    </>
  );
}

/** Name boards you pass on a bus. The one in the middle is the city, and the street behind it changes with it. */
function Cities({ scenes: all, now, onPick }: { scenes: SceneInfo[]; now: SceneInfo | null; onPick: (s: SceneInfo) => void }) {
  const scenes = useMemo(() => [...all].sort(byRoute), [all]);
  const rail = useRef<HTMLDivElement>(null);
  const at = Math.max(0, scenes.findIndex((s) => s.id === now?.id));
  // One stop for each city. The market scenes of a city are the next boards after its first one.
  const stops = scenes.flatMap((s, i) => (scenes[i - 1]?.city === s.city ? [] : [{ s, i }]));
  const go = (i: number, behavior: ScrollBehavior = "smooth") => {
    const el = rail.current?.children[i] as HTMLElement | undefined;
    const box = rail.current;
    if (el && box) box.scrollTo({ left: el.offsetLeft - (box.clientWidth - el.clientWidth) / 2, behavior });
  };

  // A slow phone can pause on the way. The rail still ends at the city that was asked for, unless a finger takes over.
  const wanted = useRef<number | null>(null);
  const send = (i: number) => {
    wanted.current = i;
    go(i);
  };

  // The stop of this city stays in the middle of the route too.
  const route = useRef<HTMLDivElement>(null);
  const city = scenes[at]?.city;
  useEffect(() => {
    const box = route.current;
    const el = box?.querySelector<HTMLElement>("[data-here]");
    if (box && el) box.scrollTo({ left: el.offsetLeft - (box.clientWidth - el.clientWidth) / 2, behavior: "smooth" });
  }, [city]);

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
        const i = far.indexOf(Math.min(...far));
        if (wanted.current !== null && wanted.current !== i) return go(wanted.current, "instant");
        wanted.current = null;
        const hit = scenes[i];
        if (hit && hit.id !== now?.id) onPick(hit);
      }, 90);
    };
    const hand = () => (wanted.current = null);
    box.addEventListener("wheel", hand, { passive: true });
    box.addEventListener("touchstart", hand, { passive: true });
    box.addEventListener("scroll", rest, { passive: true });
    return () => {
      clearTimeout(timer);
      box.removeEventListener("scroll", rest);
      box.removeEventListener("wheel", hand);
      box.removeEventListener("touchstart", hand);
    };
  }, [scenes, now, onPick]);

  const pick = (i: number) => {
    onPick(scenes[i]!);
    send(i);
  };

  const step = (by: number) => {
    const i = Math.min(scenes.length - 1, Math.max(0, at + by));
    pick(i);
    (rail.current?.children[i] as HTMLElement | undefined)?.focus({ preventScroll: true });
  };

  return (
    <>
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
          onClick={() => pick(i)}
        >
          <Board city={s.city} lang={s.lang} line={scenes[i - 1]?.city === s.city ? s.title : undefined} />
          <span className="city-place">
            <span className="city-spot">{s.place}</span>
            {t("start.meet", { who: s.npc.name, role: s.npc.role })}
          </span>
        </button>
      ))}
    </div>
    {/* Every stop at once, for a finger or a mouse. The boards above carry the same choice for the keyboard. */}
    {stops.length > 3 && (
      <div ref={route} className="route" aria-hidden="true">
        {stops.map(({ s, i }) => (
          <button key={s.id} type="button" tabIndex={-1} data-here={s.city === city || undefined} onClick={() => pick(i)}>
            <b lang={htmlLang(s.lang)}>{(LETTERS as Partial<Record<Lang, string>>)[s.lang]}</b>
          </button>
        ))}
      </div>
    )}
    </>
  );
}
