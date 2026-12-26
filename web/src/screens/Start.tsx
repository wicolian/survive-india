import { use, useEffect, useMemo, useRef, useState } from "react";
import type { Lang, SceneInfo } from "../contract";
import { useGame } from "../game/live";
import { EAR_ONLY, EAR_ONLY_LANGS, isEarOnly } from "../gentle/languages";
import { languageName, t, UI_LANGS, uiLangs } from "../i18n";
import { openPage } from "../pages";
import { Board, byRoute, cityName, LETTERS } from "../parts/Board";
import { EarRule } from "../parts/EarRule";
import { Icon, type IconName } from "../parts/Icon";
import { KeyLink } from "../parts/OwnKey";
import { Tell, TellLink } from "../parts/Tell";
import { LinesRow } from "../talk/LinesRow";
import { tongueOf } from "../phone/tongues";
import { TomorrowContext } from "../watch/context";
import { WatchButton } from "../watch/WatchParts";
import { PracticeCard } from "./PracticeCard";
import { TroubleCard } from "../parts/TroubleCard";

export function Start() {
  const { game, state } = useGame();
  const { scenes, scene, ui, trouble, sounds, rode } = state;
  // In the demo of the next day only the word that waits can be used.
  const demo = use(TomorrowContext) !== null;

  // The boards use small fonts. The ride needs the full font of its city, so it comes while the person reads.
  const lang = scene?.lang;
  useEffect(() => {
    if (!lang || lang === "en-IN") return;
    const timer = setTimeout(() => void document.fonts.load("1em Street", LETTERS[lang]).catch(() => {}), 1500);
    return () => clearTimeout(timer);
  }, [lang]);

  return (
    <>
      <header className="top on-street" inert={demo}>
        <p className="wordmark">{t("app.name")}</p>
        <label className="chip picker">
          <Icon name="globe" size={18} />
          <span className="sr">{t("start.language")}</span>
          <select value={ui} onChange={({ target: { value } }) => (isEarOnly(value) ? openPage("gentle", value) : void game.setUi(value as Lang))}>
            {uiLangs.map((l) => (
              <option key={l} value={l}>
                {l === ui ? UI_LANGS[l] : `${languageName(l, ui)} (${UI_LANGS[l]})`}
              </option>
            ))}
            {/* These open their own page. The app stays in the language of the reader. */}
            <optgroup label={t("gentle.group")}>
              {EAR_ONLY_LANGS.map((l) => (
                <option key={l} value={l}>
                  {languageName(l, ui)} ({EAR_ONLY[l].own})
                </option>
              ))}
            </optgroup>
          </select>
          <Icon name="down" size={16} />
        </label>
      </header>
      <section className="sheet start">
        <div className="sheet-body">
          {!trouble && scene && (demo || import.meta.env.VITE_TRANSPORT !== "mock") && <PracticeCard />}
          {!trouble && !demo && <LinesRow />}
          <h1>{t("start.title")}</h1>
          {trouble ? (
            <TroubleCard trouble={trouble} />
          ) : (
            <div inert={demo}>
              <p className="lead">
                {scene ? t("start.job", { goal: scene.goal, language: languageName(scene.lang, ui) }) : t("start.loading")}
              </p>
              {scenes ? <Cities scenes={scenes} now={scene} onPick={game.pick} /> : <span className="board ghost" />}
              {scene && <EarRule lang={scene.lang} />}
            </div>
          )}
        </div>
        {!trouble && (
          <div className="dock stack" inert={demo}>
            <div className="start-actions">
              <button type="button" className="btn main" disabled={!scene || state.mic !== "off"} onClick={game.go}>
                {t("start.go")}
              </button>
              <WatchButton className="btn" />
            </div>
            <div className="links">
              <button type="button" className="btn" onClick={() => openPage("say")}>
                <Icon name="voice" size={20} />
                {t("start.say")}
              </button>
              <More sounds={sounds.length} lang={scene?.lang} />
            </div>
            {rode && <TellLink />}
            <KeyLink className="link payer" />
          </div>
        )}
      </section>
    </>
  );
}

/** Everything beside the ride, behind one word. Manju phones in the language of the city when he has it. */
function More({ sounds, lang }: { sounds: number; lang?: string }) {
  const sheet = useRef<HTMLDialogElement>(null);
  const [telling, setTelling] = useState(false);
  const row = (page: "talk" | "manju" | "call" | "sign" | "ear" | "gentle" | "sounds", icon: IconName, name: string, about?: string, part?: string) => (
    <button type="button" onClick={() => (sheet.current?.close(), openPage(page, part))}>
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
          {row("talk", "mic", t("more.talk"), t("more.talkHow"))}
          {row("manju", "phone", t("more.manju"), t("more.manjuHow"), tongueOf(lang ?? "")?.lang)}
          {row("call", "phone", t("more.call"), t("more.callHow"))}
          {row("sign", "camera", t("start.sign"), t("more.sign"))}
          {row("ear", "ear", t("start.how"), t("more.ear"))}
          {row("gentle", "globe", t("more.gentle"), t("more.gentleHow"))}
          {sounds > 0 && row("sounds", "check", t("more.sounds"), t("start.sounds", { n: sounds }))}
          <button type="button" aria-haspopup="dialog" onClick={() => (sheet.current?.close(), setTelling(true))}>
            <Icon name="pen" />
            <span>
              <b>{t("tell.open")}</b>
            </span>
          </button>
          <button type="button" className="btn wide" onClick={() => sheet.current?.close()}>
            {t("street.cancel")}
          </button>
        </div>
      </dialog>
      {telling && <Tell onClose={() => setTelling(false)} />}
    </>
  );
}

/** Name boards you pass on a bus. The one in the middle is the city, and the street behind it changes with it. */
function Cities({ scenes: all, now, onPick }: { scenes: SceneInfo[]; now: SceneInfo | null; onPick: (s: SceneInfo) => void }) {
  const scenes = useMemo(() => [...all].sort(byRoute), [all]);
  const rail = useRef<HTMLDivElement>(null);
  const at = Math.max(0, scenes.findIndex((s) => s.id === now?.id));
  const { state } = useGame();
  const go = (i: number, behavior: ScrollBehavior = "smooth") => {
    const el = rail.current?.children[i] as HTMLElement | undefined;
    const box = rail.current;
    if (!el || !box) return;
    box.scrollTo({
      left: el.offsetLeft - (box.clientWidth - el.clientWidth) / 2,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : behavior,
    });
  };

  // A slow phone can pause on the way. The rail still ends at the city that was asked for, unless a finger takes over.
  const wanted = useRef<number | null>(null);
  const send = (i: number) => {
    wanted.current = i;
    go(i);
  };

  // Come back to the city of last time.
  const first = useRef(at);
  useEffect(() => go(first.current, "instant"), []);

  // The board that comes to rest in the middle is the choice.
  useEffect(() => {
    const box = rail.current;
    if (!box) return;
    let timer = 0;
    // A rotation or a change in text size can snap the rail to a different city.
    // Restore the chosen board before the scroll handler treats that as a swipe.
    let width = box.clientWidth;
    const resize = new ResizeObserver(() => {
      if (box.clientWidth === width) return;
      width = box.clientWidth;
      clearTimeout(timer);
      if (width) go(wanted.current ?? at, "instant");
    });
    resize.observe(box);
    const rest = () => {
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (!box.clientWidth || box.clientWidth !== width) return;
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
      resize.disconnect();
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
    {scenes.length > 1 && (
      <label className="city-list">
        <Icon name="globe" size={18} />
        <select aria-label={t("start.city")} value={now?.id} onChange={(e) => pick(e.target.selectedIndex)}>
          {scenes.map((s, i) => (
            <option key={s.id} value={s.id}>
              {cityName(s.city)} ({languageName(s.lang, state.ui)}){scenes[i - 1]?.city === s.city ? ` / ${s.title}` : ""}
            </option>
          ))}
        </select>
        <Icon name="down" size={18} />
      </label>
    )}
    </>
  );
}
