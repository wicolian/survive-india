import { type CSSProperties, useEffect, useRef, useState } from "react";
import type { Lang, StreetReading } from "../contract";
import { LINE, WORD } from "../audio/endpoint";
import { readingOf, SIGNS, smaller, type SignSample } from "../ear/signs";
import { useRest } from "../ear/rest";
import { useEar } from "../ear/useEar";
import { useGame } from "../game/live";
import { htmlLang, languageName, t } from "../i18n";
import { NetError, type Failure } from "../net/transport";
import { EarStrip } from "../parts/EarStrip";
import { Icon } from "../parts/Icon";
import { Letters } from "../parts/Letters";
import { Rest } from "../parts/Rest";
import { TalkButton } from "../parts/TalkButton";
import { Why, WordLines } from "../parts/WordLines";
import { PageTop } from "./EarPage";
import { allHeard } from "./EarSays";

const FIRST = 5;

interface Shot {
  photo: Blob;
  url: string;
  sample?: SignSample;
}

/** A photo of a real sign: what it says, and a line to say there. */
export function Sign() {
  const { game, state } = useGame();
  const [picked, setLang] = useState<Lang | null>(null);
  const lang = picked ?? state.scene?.lang ?? "kn-IN";
  const [shot, setShot] = useState<Shot | null>(null);
  const [reading, setReading] = useState<StreetReading | null>(null);
  /** The words that are read already, while the rest comes. */
  const [words, setWords] = useState<StreetReading["items"] | null>(null);
  const [wrong, setWrong] = useState<{ code: Failure; seen?: Lang; wait?: number; advice?: string } | null>(null);
  /** No photo can be read now. The sample signs are read already, so they stay. */
  const [rest, setRest] = useRest();
  const stop = useRef<AbortController | null>(null);

  const start = (next: Shot | null) => {
    stop.current?.abort();
    stop.current = new AbortController();
    if (shot && shot.url !== next?.url && !shot.sample) URL.revokeObjectURL(shot.url);
    setShot(next);
    setReading(null);
    setWords(null);
    setWrong(null);
    scrollTo({ top: 0 });
    return stop.current.signal;
  };
  useEffect(() => () => stop.current?.abort(), []);

  const read = async (next: Shot, as: Lang) => {
    const signal = start(next);
    setLang(as);
    try {
      const found = next.sample
        ? await readingOf(next.sample.id)
        : await game.net.street({ photo: next.photo, lang: as, player: state.ui }, signal, (items) => !signal.aborted && items.length && setWords(items));
      if (!signal.aborted) setReading(found);
    } catch (e) {
      if (signal.aborted) return;
      if (e instanceof NetError && e.failure === "budget") {
        start(null);
        return setRest({ full: e.full, retryAfter: e.retryAfter });
      }
      setWrong(e instanceof NetError ? { code: e.failure, seen: e.seen, wait: e.retryAfter, advice: e.advice } : { code: "server" });
    }
  };

  const take = async (file: File | undefined) => {
    if (!file) return;
    game.speaker.unlock();
    try {
      const photo = await smaller(file);
      void read({ photo, url: URL.createObjectURL(photo) }, lang);
    } catch {
      start(null);
      setWrong({ code: "unclear" });
    }
  };

  const picker = (camera: boolean) => (
    <label className={camera ? "btn main wide" : "link"}>
      {camera && <Icon name="camera" />}
      {t(camera ? (shot && !wrong ? "sign.other" : shot ? "sign.retake" : "sign.take") : "sign.choose")}
      <input
        className="sr"
        type="file"
        accept="image/*"
        {...(camera ? { capture: "environment" as const } : {})}
        onChange={(e) => {
          void take(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </label>
  );

  return (
    <main className="page sign" data-has={shot ? "photo" : undefined}>
      <PageTop title={t("page.sign")} />
      {shot && (
        <figure className="sign-photo" data-reading={(!reading && !wrong) || undefined}>
          <img src={shot.url} alt="" />
          {shot.sample && (
            <figcaption>
              <a href={shot.sample.page} target="_blank" rel="noreferrer">
                {t("sign.credit", { who: shot.sample.who, licence: shot.sample.licence })}
              </a>
            </figcaption>
          )}
        </figure>
      )}

      {!shot && (
        <>
          <h1>{t("sign.title")}</h1>
          <p className="lead">{t("sign.lead")}</p>
          {!rest && (
            <section>
              <h2>{t("sign.script")}</h2>
              <Letters lang={lang} label={t("sign.script")} onPick={setLang} />
            </section>
          )}
        </>
      )}

      {wrong && (
        <div className="sign-wait" role="alert">
          <h1>{wrong.seen ? t("sign.wrongScript", { language: languageName(wrong.seen, state.ui) }) : t(wrong.advice && (wrong.code === "words" || wrong.code === "unclear") ? "sign.again" : `trouble.${wrong.code}.title`)}</h1>
          {wrong.seen && shot ? (
            <button type="button" className="btn main wide" onClick={() => void read(shot, wrong.seen!)}>
              {t("sign.readIn", { language: languageName(wrong.seen, state.ui) })}
            </button>
          ) : (
            <>
              <p className="lead">{wrong.advice ?? t(`trouble.${wrong.code}.body`)}</p>
              {shot && wrong.code !== "words" && wrong.code !== "unclear" && (
                <Again after={wrong.wait ?? 0} onTap={() => void read(shot, lang)} />
              )}
            </>
          )}
        </div>
      )}

      {words && !reading && (
        <div className="sign-says">
          <h1>{t("sign.says")}</h1>
          <Lines items={words} lang={lang} waiting={!wrong} />
        </div>
      )}

      {shot && !reading && !wrong && (
        <div className="sign-wait" role="status">
          {!words && (
            <>
              <h1>{t("sign.reading")}</h1>
              <p className="lead">{t("sign.wait")}</p>
            </>
          )}
          <button type="button" className="link" onClick={() => start(null)}>
            {t("street.cancel")}
          </button>
        </div>
      )}

      {reading && <Says reading={reading} saved={!!shot?.sample} />}

      {(!shot || reading || wrong) && (
        <div className="sign-take">
          {reading || wrong?.seen || (wrong && wrong.code !== "words" && wrong.code !== "unclear") ? (
            <button type="button" className="link" onClick={() => start(null)}>
              <Icon name="camera" size={20} />
              {t("sign.other")}
            </button>
          ) : rest ? (
            <Rest {...rest} />
          ) : (
            <>
              {picker(true)}
              {picker(false)}
              <p className="note">{t("sign.sent")}</p>
            </>
          )}
        </div>
      )}

      {!shot && (
        <section>
          <h2>{t("sign.samples")}</h2>
          <ul className="sign-samples">
            {SIGNS.map((s, i) => (
              <li key={s.id} style={{ "--n": i } as CSSProperties}>
                <button
                  type="button"
                  aria-label={languageName(s.lang, state.ui)}
                  onClick={() => {
                    game.speaker.unlock();
                    void read({ photo: new Blob(), url: `/signs/${s.id}.jpg`, sample: s }, s.lang);
                  }}
                >
                  <img src={`/signs/${s.id}.jpg`} alt="" loading="lazy" />
                  <span>{languageName(s.lang, state.ui)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}

function Again({ after, onTap }: { after: number; onTap: () => void }) {
  const [left, setLeft] = useState(after);
  useEffect(() => {
    if (left <= 0) return;
    const timer = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(timer);
  }, [left]);
  return (
    <button type="button" className="btn main wide" disabled={left > 0} onClick={onTap}>
      {left > 0 ? t("trouble.wait", { n: left }) : t("trouble.again")}
    </button>
  );
}

function Lines({ items, lang, about, waiting = false }: { items: StreetReading["items"]; lang: Lang; about?: number | undefined; waiting?: boolean }) {
  const [all, setAll] = useState(false);
  // One tag on each row of a long menu says nothing. Then one sentence says it for all of them.
  const doubts = items.filter((i) => !i.sure).length;
  const mostly = doubts > 2 && doubts > items.length / 2;
  const shown = all ? items : items.slice(0, FIRST);
  return (
    <>
      {waiting ? (
        <p className="note sign-still" role="status">
          {t(items.some((i) => i.meaning) ? "sign.line" : "sign.still")}
        </p>
      ) : (
        mostly && <p className="note">{t("sign.doubt")}</p>
      )}
      <ul className="sign-items">
        {shown.map((item, i) => (
          <li key={i} data-here={i === about || undefined} style={{ "--n": Math.min(i, 9) } as CSSProperties}>
            <b lang={htmlLang(lang)}>{item.text}</b>
            <span>{item.roman}</span>
            <p>
              {item.meaning || (waiting && <i className="sign-soon" />)}
              {!item.sure && item.meaning && !mostly && <small>{t("sign.guess")}</small>}
            </p>
          </li>
        ))}
      </ul>
      {!all && items.length > FIRST && (
        <button type="button" className="link" onClick={() => setAll(true)}>
          {t("sign.more", { n: items.length })}
        </button>
      )}
    </>
  );
}

/** The words of the sign, and up to three lines to say there. */
function Says({ reading, saved }: { reading: StreetReading; saved: boolean }) {
  const { game } = useGame();
  const { items, say, lang } = reading;
  const [at, setAt] = useState(0);
  const ear = useEar();
  const line = say[at];
  return (
    <div className="sign-says">
      <h1>{t("sign.says")}</h1>
      <Lines items={items} lang={lang} about={line?.about} />
      {saved && <p className="note">{t("sign.saved")}</p>}

      {line && (
        <section className="lab sign-say">
          <h2>{t("sign.say")}</h2>
          <div className="lab-panel">
            {ear.answer ? (
              <div role="status" className="lab-answer">
                <EarStrip report={ear.answer.report} open={ear.settled ? ear.open : -1} onOpen={ear.setOpen} ready={ear.settled} />
                {ear.settled && (
                  <div className="word-card">
                    <div className="word-lines">
                      {ear.word ? <WordLines word={ear.word} report={ear.answer.report} dropped={ear.answer.dropped?.includes(ear.open) ?? false} /> : <p>{allHeard(ear.answer.report)}</p>}
                    </div>
                    <button type="button" className="ab-button" data-tone={ear.word?.verdict === "slip" && !ear.asks ? "wrong" : "unsure"} disabled={ear.mic !== "off"} onClick={ear.playWord}>
                      <Icon name="play" size={20} />
                      {t("lab.said")}
                    </button>
                    {ear.asks && <Why />}
                  </div>
                )}
              </div>
            ) : (
              <div className="sign-line">
                <b>{line.roman}</b>
                <span lang={htmlLang(lang)}>{line.text}</span>
                <p>{line.meaning}</p>
              </div>
            )}
            {ear.wrong && (
              <p className="note" role="alert">
                {ear.wrong}
              </p>
            )}
          </div>
          {ear.rest ? (
            <Rest {...ear.rest} />
          ) : (
            <div className="controls">
              <span>
                {(line.slow ?? line.audio) && (
                  <button type="button" className="side" disabled={ear.mic !== "off"} onClick={() => void game.speaker.play((line.slow ?? line.audio)!)}>
                    <Icon name="sound" />
                    {t("street.hearIt")}
                  </button>
                )}
              </span>
              <TalkButton mic={ear.mic} onTap={() => void ear.tap(line.text, lang)} max={ear.asks ? WORD.maxMs : LINE.maxMs} label={ear.asks ? t("street.sayAgain", { word: ear.asks.meantRoman }) : t(ear.answer ? "lab.again" : "lab.tap")} />
              <span>
                {say.length > 1 && (
                  <button type="button" className="side" disabled={ear.mic !== "off"} onClick={() => (ear.clear(), setAt((at + 1) % say.length))}>
                    <Icon name="next" />
                    {t("street.another")}
                  </button>
                )}
              </span>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
