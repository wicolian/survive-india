import { useEffect, useMemo, useState } from "react";
import type { HeardLang, HeardLanguage, HeardWord, PhraseHeard } from "../contract";
import { LINE } from "../audio/endpoint";
import { useTalk } from "../ear/useTalk";
import { useGame } from "../game/live";
import type { Trouble } from "../game/store";
import { EAR_ONLY, EAR_ONLY_LANGS, inScript, isEarOnly } from "../gentle/languages";
import { count, romanWords, wholePhrase } from "../gentle/round";
import { htmlLang, languageName, rich, t } from "../i18n";
import { NetError, type Transport } from "../net/transport";
import { openPage, swapPage, toGame, usePart } from "../pages";
import { useDrop } from "../parts/FilePick";
import { Icon } from "../parts/Icon";
import { Garland, type Bud } from "../parts/Garland";
import { Rest } from "../parts/Rest";
import { FileTalk, TalkButton } from "../parts/TalkButton";
import { TroubleCard } from "../parts/TroubleCard";
import { PageTop } from "./EarPage";

/** One call for the whole page, and it is the same all day. */
let kept: Promise<HeardLanguage[]> | undefined;
const languages = (net: Transport) => (kept ??= net.phrases().catch((e: unknown) => ((kept = undefined), Promise.reject(e))));

/** The 12 languages that Sarvam hears and does not speak: ten phrases, what was heard, and nobody is wrong. */
export function Gentle() {
  const part = usePart();
  return isEarOnly(part) ? <Round key={part} lang={part} /> : <Pick />;
}

function Pick() {
  const { game, state } = useGame();
  useEffect(() => void languages(game.net).catch(() => {}), [game]);
  return (
    <main className="page gentle">
      <PageTop title={t("gentle.group")} />
      <h1>{t("gentle.title")}</h1>
      <p className="lead">{t("gentle.lead")}</p>
      <ul className="gentle-pick">
        {EAR_ONLY_LANGS.map((l) => (
          <li key={l}>
            <button type="button" className="board" onClick={() => openPage("gentle", l)}>
              <b {...inScript(l)}>{EAR_ONLY[l].own}</b>
              <span>{languageName(l, state.ui)}</span>
            </button>
          </li>
        ))}
      </ul>
    </main>
  );
}

function Round({ lang }: { lang: HeardLang }) {
  const { game, state } = useGame();
  const [all, setAll] = useState<HeardLanguage | null>(null);
  const [trouble, setTrouble] = useState<Trouble | null>(null);
  const [turn, setTurn] = useState(0);
  const language = languageName(lang, state.ui);

  useEffect(() => {
    let live = true;
    const load = () => {
      setTrouble(null);
      languages(game.net).then(
        (found) => live && setAll(found.find((l) => l.lang === lang) ?? null),
        (e: unknown) => live && setTrouble({ code: e instanceof NetError ? e.failure : "server", again: load }),
      );
    };
    load();
    return () => void (live = false);
  }, [game, lang]);

  return (
    <main className="page gentle" data-round>
      <PageTop title={language} />
      {trouble ? <TroubleCard trouble={trouble} /> : all ? <Phrases key={turn} all={all} language={language} onAgain={() => setTurn(turn + 1)} /> : <span className="board ghost" role="status" aria-label={t("talk.opening")} />}
    </main>
  );
}

function Phrases({ all, language, onAgain }: { all: HeardLanguage; language: string; onAgain: () => void }) {
  const { game, state } = useGame();
  const { lang, phrases } = all;
  const [at, setAt] = useState(0);
  const [heard, setHeard] = useState<PhraseHeard | null>(null);
  /** The best try of each phrase. A phrase that was skipped has none. */
  const [tries, setTries] = useState<Record<string, boolean>>({});
  const { mic, wrong, noMic, rest, clear, tap, file } = useTalk();
  const phrase = phrases[at];

  const buds = useMemo(() => phrases.map((p, i): Bud => (p.id in tries ? "open" : i === at ? "now" : "bud")), [phrases, tries, at]);

  const listen = async (clip: { wav: Blob }, live: () => boolean) => {
    if (!phrase) return;
    const answer = await game.net.phrase({ audio: clip.wav, lang, phrase: phrase.id, ui: state.ui });
    if (!live()) return;
    setHeard(answer);
    setTries((now) => ({ ...now, [phrase.id]: now[phrase.id] || wholePhrase(answer) }));
  };
  const onFile = (f: File) => (setHeard(null), file(f, listen));
  useDrop(phrase && mic === "off" && !rest ? onFile : null);

  if (!phrase) return <Done all={all} language={language} tries={tries} buds={buds} onAgain={onAgain} />;

  const next = () => {
    clear();
    setHeard(null);
    setAt(at + 1);
  };
  const again = () => {
    setHeard(null);
    if (!noMic) tap(listen);
  };
  const last = at === phrases.length - 1;
  const roman = romanWords(phrase.roman, heard?.words.length ?? 0);

  return (
    <>
      <section className="gentle-board" key={phrase.id} aria-label={t("gentle.step", { n: at + 1, all: phrases.length })}>
        <Garland buds={buds} />
        <p className="gentle-meaning" lang="en">{phrase.meaning}</p>
        <div className="gentle-words" {...inScript(lang)} data-heard={!!heard || undefined} data-mic={mic}>
          {(heard?.words ?? phrase.text.split(/\s+/).map((meant): Partial<HeardWord> => ({ meant }))).map((w, i) => (
            <Word key={i} at={i} roman={roman[i]} {...w} />
          ))}
        </div>
        {!heard && phrase.roman && <p className="gentle-roman" lang={`${lang.slice(0, -3)}-Latn`}>{phrase.roman}</p>}
      </section>
      <div className="gentle-says" role="status">
        {wrong ? <p>{wrong}</p> : heard && <Says heard={heard} lang={lang} />}
      </div>
      {heard ? (
        <div className="gentle-next">
          <button type="button" className="btn main wide" autoFocus onClick={next}>
            {t(last ? "gentle.finish" : "gentle.next")}
          </button>
          <button type="button" className="btn wide" onClick={again}>
            <Icon name={noMic ? "file" : "mic"} size={20} />
            {t("lab.again")}
          </button>
        </div>
      ) : rest ? (
        <Rest {...rest}>
          <button type="button" className="link" onClick={next}>
            {t("gentle.skip")}
          </button>
        </Rest>
      ) : (
        <div className="controls">
          <span />
          {noMic ? (
            <FileTalk mic={mic} onFile={onFile} sending={t("gentle.listening")} />
          ) : (
            <TalkButton mic={mic} max={LINE.maxMs} label={t("lab.tap")} sending={t("gentle.listening")} onTap={() => tap(listen)} />
          )}
          <span>
            <button type="button" className="side" onClick={mic === "off" ? next : clear}>
              <Icon name={mic === "off" ? "on" : "close"} />
              {t(mic === "off" ? "gentle.skip" : "street.cancel")}
            </button>
          </span>
        </div>
      )}
      <Honest all={all} />
    </>
  );
}

/** One word of the phrase. Under it: how to say it when Sarvam wrote this word, or what Sarvam wrote in its place. */
function Word({ at, roman, meant, state, heard }: Partial<HeardWord> & { at: number; roman?: string | undefined }) {
  const { state: { ui } } = useGame();
  return (
    <span className="gentle-word" data-state={state} style={{ "--i": at } as React.CSSProperties}>
      <b>{meant}</b>
      {state && (
        <span className="gentle-mark">
          <Icon name={state === "same" ? "check" : "ear"} size={16} />
          <span className="sr" lang={htmlLang(ui)}>{t(state === "same" ? "gentle.same" : "gentle.else")}</span>
          {state === "same" && roman && <bdi className="gentle-say" lang="und-Latn">{roman}</bdi>}
          {state !== "same" && (heard ? <bdi>{heard}</bdi> : <i lang={htmlLang(ui)}>{t("gentle.nothing")}</i>)}
        </span>
      )}
    </span>
  );
}

function Says({ heard, lang }: { heard: PhraseHeard; lang: HeardLang }) {
  const { same, all } = count(heard);
  const other = heard.words.find((w) => w.state === "notCompared");
  const rest = same === all ? t(other ? "gentle.restSame" : "gentle.allSame") : same === 0 ? t("gentle.noneSame") : t("gentle.someSame", { same, all });
  return (
    <>
      {all > 0 && <p><b>{rest}</b></p>}
      {other && <p>{t(other.why === "script" ? "gentle.script" : "gentle.digits")}</p>}
      {heard.added.length > 0 && <p>{rich("gentle.added", { words: <bdi {...inScript(lang)}>{heard.added.join(" ")}</bdi> })}</p>}
    </>
  );
}

/** Always in view: how often this ear is wrong with real people. The marks are a hundred words. */
function Honest({ all }: { all: HeardLanguage }) {
  const worst = all.measured[0];
  if (!worst) return null;
  const n = Math.round(worst.wordError * 100);
  return (
    <aside className="gentle-honest">
      <span className="gentle-hundred" style={{ "--n": n } as React.CSSProperties} aria-hidden="true" />
      <p>{t("gentle.ear", { n, clips: worst.clips })}</p>
      <p className="gentle-small">
        {worst.madeBySarvam && t("gentle.madeBy")} {t("gentle.noVoice")} {t("gentle.unchecked")}
      </p>
    </aside>
  );
}

function Done({ all, language, tries, buds, onAgain }: { all: HeardLanguage; language: string; tries: Record<string, boolean>; buds: Bud[]; onAgain: () => void }) {
  const tried = Object.values(tries);
  const same = tried.filter(Boolean).length;
  return (
    <>
      <section className="gentle-board" data-done>
        <Garland buds={buds} />
        <div className="gentle-words" {...inScript(all.lang)}>
          <b>{EAR_ONLY[all.lang].own}</b>
        </div>
        <p className="gentle-meaning">{language}</p>
      </section>
      <h1>
        {tried.length === 0
          ? t("gentle.doneNone", { language })
          : tried.length === 1
            ? t(same ? "gentle.doneOne" : "gentle.doneOneElse")
            : t("gentle.done", { same, tried: tried.length })}
      </h1>
      <p className="lead">{t("gentle.ten")}</p>
      <div className="gentle-next">
        <button type="button" className="btn main wide" autoFocus onClick={toGame}>
          {t("gentle.driver")}
        </button>
        <div className="links">
          <button type="button" className="btn" onClick={() => swapPage("gentle")}>
            {t("gentle.other")}
          </button>
          <button type="button" className="btn" onClick={onAgain}>
            {t("gentle.once")}
          </button>
        </div>
      </div>
      <Honest all={all} />
    </>
  );
}
