import { useEffect, useRef, useState } from "react";
import type { Lang, StreetReading } from "../contract";
import { LINE } from "../audio/endpoint";
import { readingOf, SIGNS, smaller, type SignSample } from "../ear/signs";
import { useEar } from "../ear/useEar";
import { useGame } from "../game/live";
import { htmlLang, languageName, t } from "../i18n";
import { NetError, type Failure } from "../net/transport";
import { EarStrip } from "../parts/EarStrip";
import { Icon } from "../parts/Icon";
import { Letters } from "../parts/Letters";
import { TalkButton } from "../parts/TalkButton";
import { WordLines } from "../parts/WordLines";
import { PageTop } from "./EarPage";

const FIRST = 5;

interface Shot {
  photo: Blob;
  url: string;
  sample?: SignSample;
}

/** A photo of a real sign: what it says, and a line to say there. */
export function Sign() {
  const { game, state } = useGame();
  const [lang, setLang] = useState<Lang>(state.scene?.lang ?? "kn-IN");
  const [shot, setShot] = useState<Shot | null>(null);
  const [reading, setReading] = useState<StreetReading | null>(null);
  const [wrong, setWrong] = useState<{ code: Failure; seen?: Lang; wait?: number } | null>(null);
  const stop = useRef<AbortController | null>(null);

  const start = (next: Shot | null) => {
    stop.current?.abort();
    stop.current = new AbortController();
    if (shot && shot.url !== next?.url && !shot.sample) URL.revokeObjectURL(shot.url);
    setShot(next);
    setReading(null);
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
        : await game.net.street({ photo: next.photo, lang: as, player: state.ui }, signal);
      if (!signal.aborted) setReading(found);
    } catch (e) {
      if (signal.aborted) return;
      setWrong(e instanceof NetError ? { code: e.failure, seen: e.seen, wait: e.retryAfter } : { code: "server" });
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
      {t(camera ? (shot ? "sign.other" : "sign.take") : "sign.choose")}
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
          <section>
            <h2>{t("sign.script")}</h2>
            <Letters lang={lang} label={t("sign.script")} onPick={setLang} />
          </section>
        </>
      )}

      {shot && !reading && !wrong && (
        <div className="sign-wait" role="status">
          <h1>{t("sign.reading")}</h1>
          <p className="lead">{t("sign.wait")}</p>
          <button type="button" className="link" onClick={() => start(null)}>
            {t("street.cancel")}
          </button>
        </div>
      )}

      {wrong && (
        <div className="sign-wait" role="alert">
          <h1>{wrong.seen ? t("sign.wrongScript", { language: languageName(wrong.seen, state.ui) }) : t(`trouble.${wrong.code}.title`)}</h1>
          {wrong.seen && shot ? (
            <button type="button" className="btn main wide" onClick={() => void read(shot, wrong.seen!)}>
              {t("sign.readIn", { language: languageName(wrong.seen, state.ui) })}
            </button>
          ) : (
            <>
              <p className="lead">{t(`trouble.${wrong.code}.body`)}</p>
              {shot && wrong.code !== "words" && wrong.code !== "unclear" && wrong.code !== "budget" && (
                <Again after={wrong.wait ?? 0} onTap={() => void read(shot, lang)} />
              )}
            </>
          )}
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
            {SIGNS.map((s) => (
              <li key={s.id}>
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

/** The words of the sign, and up to three lines to say there. */
function Says({ reading, saved }: { reading: StreetReading; saved: boolean }) {
  const { game } = useGame();
  const { items, say, lang } = reading;
  const [all, setAll] = useState(false);
  const [at, setAt] = useState(0);
  const ear = useEar();
  const line = say[at];
  // One tag on each row of a long menu says nothing. Then one sentence says it for all of them.
  const doubts = items.filter((i) => !i.sure).length;
  const mostly = doubts > 2 && doubts > items.length / 2;
  const shown = all ? items : items.slice(0, FIRST);
  const mark = line ? items[line.about] : undefined;
  return (
    <div className="sign-says">
      <h1>{t("sign.says")}</h1>
      {mostly && <p className="note">{t("sign.doubt")}</p>}
      <ul className="sign-items">
        {shown.map((item, i) => (
          <li key={i} data-here={item === mark || undefined}>
            <b lang={htmlLang(lang)}>{item.text}</b>
            <span>{item.roman}</span>
            <p>
              {item.meaning}
              {!item.sure && !mostly && <small>{t("sign.guess")}</small>}
            </p>
          </li>
        ))}
      </ul>
      {!all && items.length > FIRST && (
        <button type="button" className="link" onClick={() => setAll(true)}>
          {t("sign.more", { n: items.length })}
        </button>
      )}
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
                      {ear.word ? <WordLines word={ear.word} lang={lang} who={t("lab.who")} /> : <p>{t("lab.clear")}</p>}
                    </div>
                    <button type="button" className="ab-button" data-tone={ear.word?.verdict === "slip" ? "wrong" : "unsure"} disabled={ear.mic !== "off"} onClick={ear.playWord}>
                      <Icon name="play" size={20} />
                      {t("lab.said")}
                    </button>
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
          <div className="controls">
            <span>
              {(line.slow ?? line.audio) && (
                <button type="button" className="side" disabled={ear.mic !== "off"} onClick={() => void game.speaker.play((line.slow ?? line.audio)!)}>
                  <Icon name="sound" />
                  {t("street.hearIt")}
                </button>
              )}
            </span>
            <TalkButton mic={ear.mic} onTap={() => void ear.tap(line.text, lang)} max={LINE.maxMs} label={t(ear.answer ? "lab.again" : "lab.tap")} />
            <span>
              {say.length > 1 && (
                <button type="button" className="side" disabled={ear.mic !== "off"} onClick={() => (ear.clear(), setAt((at + 1) % say.length))}>
                  <Icon name="next" />
                  {t("street.another")}
                </button>
              )}
            </span>
          </div>
        </section>
      )}
    </div>
  );
}
