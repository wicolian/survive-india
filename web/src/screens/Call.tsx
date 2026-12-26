import { useEffect, useRef, useState } from "react";
import type { CallOut, ReviewOut, SayOut } from "../contract";
import { chime } from "../audio/chime";
import { useTalk } from "../ear/useTalk";
import { useGame } from "../game/live";
import { LONG_LINE } from "../game/store";
import { htmlLang, languageName, t } from "../i18n";
import { NetError } from "../net/transport";
import { closePage } from "../pages";
import { useDrop } from "../parts/FilePick";
import { Icon } from "../parts/Icon";
import { MeterBox } from "../parts/Meter";
import { Rest } from "../parts/Rest";
import { SayLine } from "../parts/SayLine";
import { FileTalk, TalkButton } from "../parts/TalkButton";
import { Flat } from "../stage/Flat";

const WHO = { agent: "landlord-kn", name: "Uma", lang: "kn-IN" } as const;
/** For this many lines the meaning is there without a tap. */
const HELPED = 3;
const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;

type Stage = "board" | "ringing" | "talk" | "after";

/** What she does at her window after her line. */
const MOODS = { lower: "happy", agree: "happy", hold: "annoyed", again: "confused" } as const;

/** A phone call about a flat. No face to read: only the line, and a shape in a lit window. */
export function Call() {
  const { game, state } = useGame();
  const [stage, setStage] = useState<Stage>("board");
  const [call, setCall] = useState<CallOut | null>(null);
  const [lines, setLines] = useState(0);
  /** "ask": the next recording is a wish, and not a line for her. */
  const [help, setHelp] = useState<SayOut | "ask" | null>(null);
  const [meaning, setMeaning] = useState(false);
  const [talking, setTalking] = useState(false);
  const [cut, setCut] = useState(false);
  const talk = useTalk();
  const { mic, wrong, noMic, rest } = talk;
  const face = useRef<HTMLDivElement>(null);
  const language = languageName(WHO.lang, state.ui);

  const hear = async (out: CallOut, live: () => boolean) => {
    if (!out.npc.audio) return;
    setTalking(true);
    await game.speaker.play(out.npc.audio, { onLevel: (l) => face.current?.style.setProperty("--mouth", l.toFixed(2)) });
    if (live()) setTalking(false);
  };

  const ring = async () => {
    talk.clear();
    const mine = talk.turn.current;
    const live = () => mine === talk.turn.current;
    game.speaker.unlock();
    setStage("ringing");
    setCall(null);
    setLines(0);
    setHelp(null);
    setCut(false);
    chime("ring");
    try {
      const [out] = await Promise.all([game.net.call({ agent: WHO.agent, ui: state.ui }), new Promise((r) => setTimeout(r, 1500))]);
      if (!live()) return;
      setCall(out);
      setMeaning(false);
      setStage("talk");
      await hear(out, live);
    } catch (e) {
      if (!live()) return;
      talk.fail(e);
      setStage("board");
    }
  };

  const line = async (clip: { wav: Blob }, live: () => boolean) => {
    if (!call) return;
    setTalking(false);
    try {
      const out = await game.net.call({ call: call.call, audio: clip.wav, ui: state.ui });
      if (!live()) return;
      const less = call.deposit !== null && out.deposit !== null && out.deposit < call.deposit;
      setCall(out);
      setLines((n) => n + 1);
      setHelp(null);
      setMeaning(false);
      if (less) chime("good");
      void hear(out, live).then(() => live() && out.over && setStage("after"));
    } catch (e) {
      if (live() && e instanceof NetError && e.failure === "gone") setCut(true);
      throw e;
    }
  };
  const wish = async (clip: { wav: Blob }, live: () => boolean) => {
    const found = await game.net.say({ audio: clip.wav, lang: WHO.lang, ui: state.ui });
    if (!live()) return;
    if (!found.sure) return talk.setWrong(found.advice ?? t("trouble.server.title"));
    setHelp(found);
    if (found.audio) void game.speaker.play(found.audio);
  };
  const got = help === "ask" ? wish : line;

  const hangUp = () => {
    talk.clear();
    setTalking(false);
    chime("hang");
    if (lines) setStage("after");
    else setStage("board");
  };
  const onFile = (f: File) => talk.file(f, got);
  useDrop(stage === "talk" && noMic && !rest && mic === "off" ? onFile : null);

  const back = (
    <button type="button" className="round" aria-label={t("back")} onClick={closePage}>
      <Icon name="close" />
    </button>
  );

  if (stage === "board" || stage === "ringing")
    return (
      <main className="play phone" data-stage={stage}>
        <Flat at={face} npc="idle" mode={stage === "ringing" ? "rings" : "board"} />
        <header className="top on-street">{back}</header>
        <div className="to-let">
          <span className="board">
            <b lang="kn">ಮನೆ ಬಾಡಿಗೆಗೆ ಇದೆ</b>
            <span>{t("call.board")}</span>
          </span>
        </div>
        <section className="sheet">
          <div className="sheet-body">
            <h1 className="small">{t(stage === "ringing" ? "call.ringing" : "call.title", { who: WHO.name })}</h1>
            <p className="lead">{t("call.job", { who: WHO.name, language })}</p>
            {wrong && (
              <p className="note" role="alert">
                {wrong}
              </p>
            )}
          </div>
          <div className="dock">
            {stage === "ringing" ? (
              <span className="progress" role="status" aria-label={t("call.ringing", { who: WHO.name })} />
            ) : rest ? (
              <Rest {...rest} />
            ) : (
              <button type="button" className="btn main wide" onClick={() => void ring()}>
                <Icon name="phone" />
                {t("call.go", { who: WHO.name })}
              </button>
            )}
          </div>
        </section>
      </main>
    );

  if (stage === "after" && call) return <After call={call} again={() => void ring()} />;
  if (!call) return null;

  const { npc } = call;
  const helped = meaning || lines < HELPED;
  const mood = (lines && call.did && call.did in MOODS && MOODS[call.did as keyof typeof MOODS]) || "idle";
  const off = call.asked && call.deposit !== null ? call.asked - call.deposit : 0;
  return (
    <main className="play phone" data-stage="talk">
      <Flat at={face} npc={mic === "listening" ? "listening" : talking ? "talking" : mood} mode={cut ? "dark" : undefined} />
      <header className="top on-street">
        {back}
        {call.deposit !== null && (
          <MeterBox
            less={off > 0 && (
              <span className="meter-less" key={call.deposit}>
                {t("call.less", { n: rupees(off) })}
              </span>
            )}
          >
            <span className="meter-who">{t("call.deposit")}</span>
            <span className="meter-digits">{rupees(call.deposit)}</span>
          </MeterBox>
        )}
      </header>
      <div className="caption on-street">
        <span className="caller">{WHO.name}</span>
        <button type="button" key={lines} data-long={npc.text.length > LONG_LINE || undefined} aria-live="polite" onClick={() => (setMeaning(true), void game.speaker.play(npc.audio))}>
          <span className="caption-line" lang={htmlLang(WHO.lang)}>
            {npc.text}
          </span>
          {npc.meaning &&
            (helped ? <span className="caption-means">{npc.meaning}</span> : <span className="caption-more">{t("street.tapMeaning")}</span>)}
        </button>
      </div>
      <section className="sheet street">
        <div className="sheet-body">
          {help === "ask" ? (
            <div className="hint">
              <p className="say">{t("call.wish")}</p>
              <p className="say-means">{t("call.wishHow", { language })}</p>
            </div>
          ) : help ? (
            <SayLine line={help} lang={WHO.lang} busy={mic !== "off"} />
          ) : call.heard ? (
            <div className="hint" key={lines}>
              <p className="cue">{t("call.heard", { who: WHO.name })}</p>
              <p className="say heard" lang={htmlLang(call.heard.lang ?? WHO.lang)}>
                {call.heard.text}
              </p>
              {call.advice && <p className="advice">{call.advice}</p>}
            </div>
          ) : (
            <div className="hint">
              <p className="say">{t("call.first")}</p>
              <p className="say-means">{t("call.firstHow")}</p>
            </div>
          )}
        </div>
        <div className="dock">
          {wrong && (
            <p className="note" role="alert">
              {wrong}
            </p>
          )}
          {rest ? (
            <Rest {...rest}>
              <button type="button" className="link" onClick={hangUp}>
                {t("call.end")}
              </button>
            </Rest>
          ) : cut ? (
            <button type="button" className="btn main wide" onClick={() => void ring()}>
              <Icon name="phone" />
              {t("call.again")}
            </button>
          ) : (
            <div className="controls">
              <span>
                <button
                  type="button"
                  className="side"
                  disabled={mic !== "off"}
                  onClick={() => {
                    talk.clear();
                    setTalking(false);
                    setHelp(help ? null : "ask");
                  }}
                >
                  <Icon name={help ? "back" : "voice"} />
                  {t(help ? "call.noHelp" : "call.help", { who: WHO.name })}
                </button>
              </span>
              {noMic ? (
                <FileTalk mic={mic} onFile={onFile} />
              ) : (
                <TalkButton
                  key={help === "ask" ? "wish" : "line"}
                  mic={mic}
                  max={10_000}
                  onTap={() => talk.tap(got)}
                  label={t(help === "ask" ? "say.tap" : "call.talk", { who: WHO.name })}
                />
              )}
              <span>
                {mic === "listening" || mic === "opening" ? (
                  <button type="button" className="side" onClick={talk.clear}>
                    <Icon name="close" />
                    {t("street.cancel")}
                  </button>
                ) : (
                  <button type="button" className="side hang" disabled={mic !== "off"} onClick={hangUp}>
                    <Icon name="phone" />
                    {t("call.end")}
                  </button>
                )}
              </span>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}

/** After the call: the money first, then how the call went, then one thing to do better. */
function After({ call, again }: { call: CallOut; again: () => void }) {
  const { game, state } = useGame();
  const [review, setReview] = useState<ReviewOut | null>(null);
  const [none, setNone] = useState(false);
  const flat = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let gone = false;
    game.net.review({ call: call.call, ui: state.ui }).then(
      (r) => !gone && setReview(r),
      () => !gone && setNone(true),
    );
    return () => {
      gone = true;
    };
  }, [game, call, state.ui]);

  const { asked, deposit, agreed } = call;
  const kept = asked && deposit !== null ? asked - deposit : 0;
  const of = review?.turns.length ?? 0;
  const best = review && review.best !== null ? review.turns[review.best] : undefined;
  const language = languageName(call.lang, state.ui);
  return (
    <main className="play phone" data-stage="after">
      <Flat at={flat} npc={agreed || kept ? "happy" : "leaving"} mode={agreed ? "keys" : kept ? undefined : "dark"} />
      <header className="top on-street">
        <button type="button" className="round" aria-label={t("back")} onClick={closePage}>
          <Icon name="close" />
        </button>
      </header>
      <section className="sheet won">
        <div className="sheet-body">
          <h1 className="small">{t(agreed ? "call.won" : kept ? "call.lower" : "call.over", { who: call.name })}</h1>
          {asked !== null && deposit !== null && (
            <div className="receipt">
              <p className="receipt-place">{t("call.place")}</p>
              <dl>
                <div>
                  <dt>{t("call.asked")}</dt>
                  <dd className={kept ? "struck" : undefined}>{rupees(asked)}</dd>
                </div>
                <div className="total">
                  <dt>{t(agreed ? "call.yours" : "call.last")}</dt>
                  <dd>{rupees(deposit)}</dd>
                </div>
                {kept > 0 && (
                  <div className="kept">
                    <dt>{t("won.kept")}</dt>
                    <dd>{rupees(kept)}</dd>
                  </div>
                )}
              </dl>
            </div>
          )}
          {review ? (
            <div className="review">
              <ul>
                {([["call.stayed", review.stayed], ["call.fits", review.fits], ["call.polite", review.polite]] as const).map(([key, n]) => (
                  <li key={key}>
                    <b>{t("numbers.of", { a: n, of })}</b> {t(key, { language })}
                  </li>
                ))}
              </ul>
              {best && (
                <p className="best">
                  {t("call.best")} <q lang={htmlLang(call.lang)}>{best.text}</q>
                </p>
              )}
              <p className="advice">{review.advice}</p>
            </div>
          ) : (
            !none && (
              <div className="review" role="status">
                <p className="note">{t("call.reading")}</p>
                <span className="progress" />
              </div>
            )
          )}
        </div>
        <div className="dock stack">
          <button type="button" className="btn main wide" onClick={again}>
            <Icon name="phone" />
            {t("call.again")}
          </button>
          <button type="button" className="link" onClick={closePage}>
            {t("call.street")}
          </button>
        </div>
      </section>
    </main>
  );
}
