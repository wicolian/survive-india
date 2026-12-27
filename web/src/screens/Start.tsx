import { use, useEffect, useMemo, useRef, useState } from "react";
import type { Lang, SceneInfo } from "../contract";
import { asksFirst } from "../game/first";
import { useGame } from "../game/live";
import { EAR_ONLY, EAR_ONLY_LANGS, isEarOnly } from "../gentle/languages";
import { languageName, t, UI_LANGS, uiLangs } from "../i18n";
import { openPage } from "../pages";
import { askForKey } from "../own-key";
import { byRoute, cityName, LETTERS } from "../parts/Board";
import { Icon, type IconName } from "../parts/Icon";
import { KeyLink, useOwnKey } from "../parts/OwnKey";
import { Tell } from "../parts/Tell";
import { LinesRow } from "../talk/LinesRow";
import { tongueOf } from "../phone/tongues";
import { TomorrowContext } from "../watch/context";
import { WatchButton } from "../watch/WatchParts";
import { First } from "./First";
import { PracticeCard } from "./PracticeCard";
import { TroubleCard } from "../parts/TroubleCard";

export function Start() {
  const { game, state } = useGame();
  const { scenes, scene, ui, trouble, sounds } = state;
  const own = useOwnKey();
  // In the demo of the next day only the word that waits can be used.
  const demo = use(TomorrowContext) !== null;
  const [asking, setAsking] = useState(() => !demo && asksFirst());
  const first = asking && scenes !== null && !trouble;

  // Load the full font of the chosen city while the person reads.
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
          {trouble ? (
            <TroubleCard trouble={trouble} />
          ) : first ? (
            <First scenes={scenes} onDone={() => setAsking(false)} />
          ) : (
            <>
              <div className="destination" inert={demo}>
                <h1>{scene?.goal ?? t("start.loading")}</h1>
                {scenes && <Cities scenes={scenes} now={scene} onPick={game.pick} />}
                {state.left && (
                  <button type="button" className="btn main wide" onClick={() => void game.takeUp()}>
                    {t("street.carryOn")}
                  </button>
                )}
                <button type="button" className={state.left ? "btn wide" : "btn main wide"} disabled={!scene || state.mic !== "off"} onClick={game.go}>
                  {t(state.left ? "trouble.newRide" : "start.go")}
                </button>
              </div>
              {scene && (demo || import.meta.env.VITE_TRANSPORT !== "mock") && <PracticeCard />}
              {!demo && <LinesRow />}
              {own && !demo && <KeyLink className="link payer" />}
            </>
          )}
        </div>
        {!trouble && !first && (
          <div className="dock start-actions" inert={demo}>
            <WatchButton className="link" label={t("start.watch")} />
            <More own={own} sounds={sounds.length} lang={scene?.lang} />
          </div>
        )}
      </section>
    </>
  );
}

function More({ sounds, lang, own }: { own: boolean; sounds: number; lang?: string }) {
  const sheet = useRef<HTMLDialogElement>(null);
  const [telling, setTelling] = useState(false);
  const row = (page: "talk" | "manju" | "call" | "say" | "sign" | "ear" | "gentle" | "sounds", icon: IconName, name: string, about?: string, part?: string) => (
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
      <button type="button" className="link" aria-haspopup="dialog" onClick={() => sheet.current?.showModal()}>
        <Icon name="grid" size={18} />
        {t("start.more")}
      </button>
      <dialog
        ref={sheet}
        className="more"
        aria-label={t("start.more")}
        onClick={(e) => e.target === e.currentTarget && sheet.current?.close()}
        onClose={(e) => e.currentTarget.querySelectorAll("details").forEach((panel) => (panel.open = false))}
      >
        <div>
          {row("talk", "mic", t("more.talk"))}
          <details name="options">
            <summary><Icon name="phone" />{t("more.calls")}<Icon name="down" size={18} /></summary>
            {row("manju", "phone", t("more.manju"), t("more.manjuHow"), tongueOf(lang ?? "")?.lang)}
            {row("call", "phone", t("more.call"), t("more.callHow"))}
          </details>
          {row("sign", "camera", t("start.sign"))}
          <details name="options" className="other-options">
            <summary>{t("more.other")}<Icon name="down" size={18} /></summary>
            {row("say", "voice", t("start.say"))}
            {row("ear", "ear", t("start.how"), t("more.ear"))}
            {row("gentle", "globe", t("more.gentle"), t("more.gentleHow"))}
            {sounds > 0 && row("sounds", "check", t("more.sounds"), t("start.sounds", { n: sounds }))}
            <button type="button" aria-haspopup="dialog" onClick={() => (sheet.current?.close(), setTelling(true))}>
              <Icon name="pen" />
              {t("tell.open")}
            </button>
            <button type="button" aria-haspopup="dialog" onClick={() => (sheet.current?.close(), askForKey())}>
              <Icon name="key" />
              {t(own ? "key.on" : "key.offer")}
            </button>
          </details>
          <button type="button" className="btn wide" onClick={() => sheet.current?.close()}>
            {t("street.cancel")}
          </button>
        </div>
      </dialog>
      {telling && <Tell onClose={() => setTelling(false)} />}
    </>
  );
}

function Cities({ scenes: all, now, onPick }: { scenes: SceneInfo[]; now: SceneInfo | null; onPick: (s: SceneInfo) => void }) {
  const scenes = useMemo(() => [...all].sort(byRoute), [all]);
  const { state } = useGame();
  return (
    <label className="city-list">
      <Icon name="globe" size={18} />
      <select aria-label={t("start.city")} value={now?.id} onChange={(e) => onPick(scenes[e.target.selectedIndex]!)}>
        {scenes.map((s, i) => (
          <option key={s.id} value={s.id}>
            {cityName(s.city)} ({languageName(s.lang, state.ui)}){scenes[i - 1]?.city === s.city ? ` / ${s.title}` : ""}
          </option>
        ))}
      </select>
      <Icon name="down" size={18} />
    </label>
  );
}
