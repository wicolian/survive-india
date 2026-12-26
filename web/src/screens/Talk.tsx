import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Lang, Line, OwnNo, OwnPart, OwnPlace, OwnTalk, OwnTurn, OwnWord } from "../contract";
import { account } from "../account/api";
import { chime } from "../audio/chime";
import { LINE, WORD } from "../audio/endpoint";
import { useTalk } from "../ear/useTalk";
import { inDoubt } from "../ear/doubt";
import { useGame } from "../game/live";
import { saves } from "../game/saves";
import { LONG_LINE } from "../game/store";
import { htmlLang, languageName, rich, t, type Key } from "../i18n";
import { NetError } from "../net/transport";
import { closePage, openPage, swapPage, usePart } from "../pages";
import { EarStrip } from "../parts/EarStrip";
import { useDrop } from "../parts/FilePick";
import { Icon } from "../parts/Icon";
import { Letters } from "../parts/Letters";
import { Rest } from "../parts/Rest";
import { FileTalk, TalkButton } from "../parts/TalkButton";
import { Proof } from "../parts/WordLines";
import { keepTalk, lines } from "../talk/lines";
import { Place } from "../talk/Place";
import { cards, dropCard, keepCard, type Card } from "../talk/cards";
import { exampleWish, openExample, type Example } from "../talk/example";
import { notHeard } from "./EarSays";
import { Lines } from "./Lines";
import { PageTop } from "./EarPage";

/** The same sound, slower. It is played on the phone, so nobody pays for a second one. */
const SLOW = 0.72;
/** The page asks for these three without a microphone. */
const WISHES = ["own.ex1", "own.ex2", "own.ex3"] as const satisfies readonly Key[];

type Wish = { audio: Blob } | { wish: string };
/** What is known of the talk while it is being made. */
interface Making {
  role?: string;
  opening?: Line;
  place?: OwnPlace;
}

/** "#talk/lines": the lines of all talks, on another day. */
export const Talk = () => (usePart() === "lines" ? <Lines /> : <OwnTalkPage />);

/** "Practise your own talk": say which talk you need, have it with a person of the street, and keep the three lines. */
function OwnTalkPage() {
  const { game, state } = useGame();
  const part = usePart();
  const [stage, setStage] = useState<"wish" | "talk" | "card">("wish");
  const [lang, setLang] = useState<Lang>("kn-IN");
  const [no, setNo] = useState<OwnNo | null>(null);
  const [making, setMaking] = useState<Making>({});
  const [own, setOwn] = useState<OwnTalk | null>(null);
  const [turn, setTurn] = useState<OwnTurn | null>(null);
  /** What the person said last. A question about one word leaves it standing. */
  const [spoke, setSpoke] = useState<Line | null>(null);
  const [example, setExample] = useState<Example | null>(null);
  const [card, setCard] = useState<Card | null>(null);
  const [talking, setTalking] = useState(false);
  /** The clip of the last line, to hear the own slip next to the right word. */
  const [clip, setClip] = useState<Blob | string | null>(null);
  /** The wish that did not get through, for one tap. */
  const [failed, setFailed] = useState<Wish | null>(null);
  const talk = useTalk();
  const { wrong, noMic, rest } = talk;
  /** "Carry on" is a call too. A second tap must not send it twice. */
  const [skipping, setSkipping] = useState(false);
  const mic = skipping ? "sending" : talk.mic;
  const face = useRef<HTMLDivElement>(null);
  /** The voice of the player and not a file, for the words that come back tomorrow. */
  const voice = useRef(false);

  const plays = useRef(0);
  const hear = async (sound: string | Blob | undefined, by: "person" | "helper" = "helper", rate = 1) => {
    if (!sound) return;
    const mine = ++plays.current;
    setTalking(by === "person");
    await game.speaker.play(sound, { rate, ...(by === "person" ? { onLevel: (l: number) => face.current?.style.setProperty("--mouth", l.toFixed(2)) } : {}) });
    if (mine === plays.current) setTalking(false);
  };

  const make = async (wish: Wish, live: () => boolean) => {
    setNo(null);
    setFailed(null);
    setExample(null);
    setOwn(null);
    setTurn(null);
    setSpoke(null);
    setClip(null);
    setMaking({});
    setStage("talk");
    const got = (p: OwnPart) => {
      if (!live() || "talk" in p || "no" in p) return;
      setMaking((m) => ({ ...m, ...p }));
      if ("opening" in p) void hear(p.opening.audio, "person");
    };
    try {
      const made = await game.net.plan({ ...wish, lang, ui: state.ui }, undefined, got);
      if (!live()) return;
      if ("no" in made) {
        setNo(made.no);
        return setStage("wish");
      }
      setOwn(made);
    } catch (e) {
      if (!live()) return;
      game.speaker.stop();
      setStage("wish");
      if (e instanceof NetError && e.failure !== "audio" && e.failure !== "budget") setFailed(wish);
      throw e;
    }
  };

  /** Work that begins with a tap and not with a clip. */
  const run = async (work: (live: () => boolean) => Promise<void>) => {
    talk.clear();
    const mine = talk.turn.current;
    const live = () => mine === talk.turn.current;
    game.speaker.unlock();
    try {
      await work(live);
    } catch (e) {
      if (live()) talk.fail(e);
    }
  };

  const finish = (from: OwnTalk, out: OwnTurn) => {
    const done = cardOf(from, out);
    if (!example) {
      keepCard(done);
      keepTalk(from, out.watch);
    }
    setCard(done);
    if (done.ready) chime("good");
  };

  const answered = (from: OwnTalk, out: OwnTurn, live: () => boolean) => {
    // A word that was wrong, and right on the next try in the player's own voice, can come back on another day.
    const fixed = voice.current && turn?.word && out.watch.find((w) => w.text === turn.word?.text && w.fixed && w.practice);
    if (fixed && !example) remember(fixed, from.lang);
    setTurn(out);
    if (out.npc) setSpoke(out.npc);
    if (out.over) finish(from, out);
    // With a line that was skipped the talk stays open, and it can still be said.
    return hear(out.npc?.audio, "person").then(() => live() && out.over && !out.missed?.length && setStage("card"));
  };

  const line = async (said: { wav: Blob }, live: () => boolean) => {
    if (!own) return;
    setClip(said.wav);
    try {
      const out = await game.net.own({ talk: turn?.talk ?? own.talk, audio: said.wav, ui: state.ui });
      if (live()) void answered(own, out, live);
    } catch (e) {
      if (live() && e instanceof NetError && e.failure === "gone") setStage("wish");
      throw e;
    }
  };
  const skip = () =>
    run(async (live) => {
      if (!own) return;
      setSkipping(true);
      try {
        const out = await game.net.own({ talk: turn?.talk ?? own.talk, skip: "yes", ui: state.ui });
        if (live()) void answered(own, out, live);
      } finally {
        setSkipping(false);
      }
    });

  /** The recorded talk plays by itself. A pause goes on with the clip that was cut. */
  const step = useRef(0);
  const [learner, setLearner] = useState(false);
  const [paused, setPaused] = useState(false);
  const playOn = async (e: Example, live: () => boolean) => {
    for (let now = e.steps[step.current]; now; now = e.steps[step.current]) {
      setLearner(true);
      setClip(now.clip);
      const how = await game.speaker.play(now.clip);
      if (!live()) return;
      setLearner(false);
      // A page that was opened by a link has no tap yet, and the browser wants one before a sound.
      if (how !== "played") return setPaused(true);
      step.current++;
      await answered(e.talk, now.out, live);
      if (!live()) return;
    }
  };
  const pause = () => {
    talk.clear();
    setLearner(false);
    setTalking(false);
    setPaused(true);
  };
  const goOn = () =>
    run(async (live) => {
      setPaused(false);
      if (example) await playOn(example, live);
    });
  const watchExample = () =>
    run(async (live) => {
      const e = await openExample(state.ui);
      if (!live()) return;
      step.current = 0;
      setLearner(false);
      setPaused(false);
      setExample(e);
      await begin(e.talk);
      if (live()) await playOn(e, live);
    });
  const begin = (from: OwnTalk) => {
    setOwn(from);
    setTurn(null);
    setSpoke(null);
    setClip(null);
    setStage("talk");
    return hear(from.opening.audio, "person");
  };
  /** Back to the first line that was skipped. The server takes it with the seal of the last turn. */
  const sayMissed = () => {
    const first = turn?.missed?.[0];
    if (!turn || first === undefined) return;
    talk.clear();
    const { npc: _, word: __, ear: ___, ...rest } = turn;
    setTurn({ ...rest, step: "goes", at: first, over: false });
    setStage("talk");
  };
  const again = () => {
    if (example) return void watchExample();
    talk.clear();
    game.speaker.unlock();
    setMaking({});
    void begin(card!.talk);
  };

  const fresh = () => {
    talk.clear();
    setLearner(false);
    setExample(null);
    setOwn(null);
    setTurn(null);
    setCard(null);
    setNo(null);
    setStage("wish");
  };
  /** The lines are of use also when the talk ends early. */
  const toCard = () => {
    talk.clear();
    setLearner(false);
    if (!own) return;
    const early = turn?.over ? cardOf(own, turn) : { at: Date.now(), talk: own, watch: turn?.watch ?? [], ready: false };
    if (!example) keepCard(early);
    setCard(early);
    setStage("card");
  };

  // Each stage begins at its top, also when a small phone has scrolled the one before.
  useEffect(() => {
    scrollTo(0, 0);
  }, [stage]);

  // "#talk/example" opens the recorded talk, so another page can link to it.
  useEffect(() => {
    if (part !== "example") return;
    swapPage("talk");
    void watchExample();
  }, [part]);

  const now = stage === "talk" ? line : (c: { wav: Blob }, live: () => boolean) => make({ audio: c.wav }, live);
  const onFile = (f: File) => {
    voice.current = false;
    talk.file(f, now);
  };
  const onTap = () => {
    voice.current = true;
    talk.tap(now, stage === "talk" && turn?.word ? WORD : LINE);
  };
  useDrop(mic === "off" && !rest && !example && stage !== "card" && (stage === "wish" || own !== null) ? onFile : null);

  if (stage === "card" && card)
    return <Pocket card={card} recorded={example !== null} again={again} rest={turn?.over && turn.missed?.length ? sayMissed : undefined} other={fresh} hear={(s, slow) => (game.speaker.unlock(), void hear(s, "helper", slow ? SLOW : 1))} drop={() => (dropCard(card), fresh())} />;

  if (stage === "wish")
    return (
      <Wishes
        lang={lang}
        onLang={(l) => (talk.clear(), setNo(null), setLang(l))}
        talk={talk}
        no={no}
        failed={failed !== null}
        retry={() => failed && void run((live) => make(failed, live))}
        ask={(wish) => void run((live) => make({ wish }, live))}
        example={() => void watchExample()}
        open={(c) => (talk.clear(), setCard(c), setStage("card"))}
        onTap={onTap}
        onFile={onFile}
      />
    );

  const role = own?.role ?? making.role;
  const npc = spoke ?? own?.opening ?? making.opening;
  if (!npc)
    return (
      <main className="page own own-wait">
        <Writing />
        <button type="button" className="link own-cancel" onClick={fresh}>
          {t("street.cancel")}
        </button>
      </main>
    );

  const word = turn?.word;
  const missed = turn?.missed ?? [];
  const mood = turn?.word ? "confused" : turn?.over && !missed.length ? "happy" : "idle";
  const at = Math.min(turn?.at ?? 0, 2);
  const cards = (
    <button type="button" className="btn main wide" onClick={toCard}>
      {t("own.card")}
    </button>
  );
  return (
    <main className="play phone own" data-stage="talk">
      <Corner at={face} npc={mic === "listening" || learner ? "listening" : talking ? "talking" : mood} place={own?.place ?? making.place ?? "home"} lang={own?.lang ?? lang} city={own?.city} />
      <header className="top on-street">
        <button type="button" className="round" aria-label={t("back")} onClick={own && turn ? toCard : fresh}>
          <Icon name="close" />
        </button>
        {example && <p className="own-tag">{t("own.recorded")}</p>}
      </header>
      <div className="caption on-street">
        {role && <span className="caller">{t("own.your", { role })}</span>}
        <button type="button" key={npc.text} data-long={npc.text.length > LONG_LINE || undefined} aria-live="polite" onClick={() => void hear(npc.audio, "person")}>
          <span className="caption-line" lang={htmlLang(own?.lang ?? lang)}>
            {npc.text}
          </span>
          {npc.meaning && npc.meaning !== npc.text && <span className="caption-means">{npc.meaning}</span>}
        </button>
      </div>
      <section className="sheet street" data-review={word ? true : undefined}>
        <div className="sheet-body">
          {!own ? (
            <Writing />
          ) : turn?.over ? (
            <p className="say centre">{missed.length ? t("own.said", { n: 3 - missed.length, of: 3 }) : t("own.ready")}</p>
          ) : word && turn ? (
            <OneWord own={own} turn={turn} word={word} busy={mic !== "off" || learner} hear={hear} clip={clip} />
          ) : (
            <NextLine own={own} turn={turn} at={at} busy={mic !== "off" || learner} hear={example ? undefined : hear} />
          )}
        </div>
        <div className="dock">
          {wrong && (
            <p className="note" role="alert">
              {wrong}
            </p>
          )}
          {!own ? (
            <button type="button" className="link own-cancel" onClick={fresh}>
              {t("street.cancel")}
            </button>
          ) : example ? (
            turn?.over ? cards : (
              <button type="button" className="btn wide own-pause" onClick={paused ? () => void goOn() : pause}>
                <Icon name={paused ? "play" : "pause"} size={20} />
                {t(paused ? "own.goOn" : "own.pause")}
              </button>
            )
          ) : rest ? (
            <Rest {...rest} first={cards} />
          ) : turn?.over ? (
            missed.length ? (
              <>
                <button type="button" className="btn main wide" onClick={sayMissed}>
                  {t(missed.length === 1 ? "own.sayLast" : "own.sayRest")}
                </button>
                <button type="button" className="link own-cancel" onClick={toCard}>
                  {t("own.card")}
                </button>
              </>
            ) : cards
          ) : (
            <div className="controls">
              <span>
                <button type="button" className="side" disabled={mic !== "off"} onClick={toCard}>
                  <Icon name="list" />
                  {t("own.card")}
                </button>
              </span>
              {noMic ? (
                <FileTalk mic={mic} onFile={onFile} />
              ) : (
                <TalkButton
                  key={word ? word.text : "line"}
                  mic={mic}
                  max={word ? WORD.maxMs : LINE.maxMs}
                  label={word ? t("street.sayAgain", { word: word.roman }) : t("lab.tap")}
                  onTap={onTap}
                />
              )}
              <span>
                {mic === "listening" || mic === "opening" ? (
                  <button type="button" className="side" onClick={talk.clear}>
                    <Icon name="close" />
                    {t("street.cancel")}
                  </button>
                ) : (
                  <button type="button" className="side" disabled={mic !== "off"} onClick={() => void skip()}>
                    <Icon name="skip" />
                    {t("own.skip")}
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

/** Ready is only who said all three lines. */
function cardOf(talk: OwnTalk, { watch, missed = [] }: OwnTurn): Card {
  return { at: Date.now(), talk, watch, ready: !missed.length, ...(missed.length ? { said: 3 - missed.length } : {}) };
}

function remember(w: OwnWord, lang: Lang) {
  const slip = {
    lang, meant: w.text, heard: w.heard ?? "", meantRoman: w.roman, heardRoman: w.heardRoman ?? "",
    ...(w.meaning ? { meantMeaning: w.meaning } : {}), ...(w.heardMeaning ? { heardMeaning: w.heardMeaning } : {}),
  };
  saves.write(() => account.addSlips({ slips: [slip], right: [{ lang, meant: w.text }] }), [{ lang, meant: w.text }]);
}

/** The person of this language, in the place of their role. */
function Corner({ at, npc, place, lang, city }: { at: React.RefObject<HTMLDivElement | null>; npc: string; place: OwnPlace; lang: Lang; city?: string | undefined }) {
  const { state } = useGame();
  // The floor of the picture ends where the words begin.
  useEffect(() => {
    const words = at.current?.parentElement?.querySelector<HTMLElement>(".caption");
    const sheet = at.current?.parentElement?.querySelector<HTMLElement>(".sheet");
    if (!words || !sheet) return;
    const look = () => {
      const top = (words.querySelector("button") ?? sheet).getBoundingClientRect().top + scrollY;
      at.current?.style.setProperty("--road-end", `${Math.round(top)}px`);
    };
    look();
    const watch = new ResizeObserver(look);
    watch.observe(sheet);
    watch.observe(words);
    return () => watch.disconnect();
  });
  return (
    <div ref={at} className="stage" data-near data-npc={npc} aria-hidden="true">
      <Place place={place} city={city ?? state.scenes?.find((s) => s.lang === lang)?.city} />
    </div>
  );
}

const Writing = () => (
  <div className="own-writing" role="status">
    <p className="say centre">{t("own.step3")}...</p>
    <span className="progress" />
  </div>
);

type Hear = (sound: string | Blob | undefined, by?: "person" | "helper", rate?: number) => Promise<void>;

function Sounds({ audio, busy, hear, children }: { audio?: string | undefined; busy: boolean; hear: Hear; children?: ReactNode }) {
  return (
    <div className="ab">
      {audio && (
        <>
          <button type="button" className="ab-button" data-tone="right" disabled={busy} onClick={() => void hear(audio)}>
            <Icon name="play" size={20} />
            {t("say.hear")}
          </button>
          {!children && (
            <button type="button" className="ab-button" data-tone="unsure" disabled={busy} onClick={() => void hear(audio, "helper", SLOW)}>
              <Icon name="play" size={20} />
              {t("say.slow")}
            </button>
          )}
        </>
      )}
      {children}
    </div>
  );
}

/** The line to say now, and one word about the line before it. `hear` is not there in the recorded talk: it plays by itself. */
function NextLine({ own, turn, at, busy, hear }: { own: OwnTalk; turn: OwnTurn | null; at: number; busy: boolean; hear?: Hear | undefined }) {
  const line = own.lines[at]!;
  const ear = turn?.ear;
  const missed = turn?.step === "again";
  const clear = turn?.step === "goes" && ear && ear.words.every((w) => w.verdict === "ok");
  const about = missed ? t("own.part") : turn?.step === "aside" ? t("own.aside") : clear ? t(ear.words.length > 1 ? "own.clear" : "own.fixed", { word: ear.words[0]!.meantRoman }) : ear && notHeard(ear);
  return (
    <div className="hint own-line" key={at}>
      {about && (
        <p className="own-about" role="status" data-tone={clear ? "right" : undefined}>
          {clear && <Icon name="check" size={18} />}
          {about}
        </p>
      )}
      <p className="cue">{t("own.of", { n: at + 1, of: own.lines.length })}</p>
      <p className="say">{line.roman}</p>
      <p className="say-own" lang={htmlLang(own.lang)}>
        {line.text}
      </p>
      {line.meaning !== line.text && <p className="say-means">{line.meaning}</p>}
      {hear && <Sounds audio={line.audio} busy={busy} hear={hear} />}
      {own.topic !== "other" && <p className="note">{t("own.words")}</p>}
    </div>
  );
}

/** One word holds the talk: it was heard as another one, or only a second try can tell. */
function OneWord({ own, turn, word, busy, hear, clip }: { own: OwnTalk; turn: OwnTurn; word: OwnWord; busy: boolean; hear: Hear; clip: Blob | string | null }) {
  const { ear, step } = turn;
  const slip = ear?.words.find((w) => w.meant === word.text);
  const doubt = step === "ask" || (slip && inDoubt(slip));
  const cue = step === "repeat" ? "slip.notYet" : doubt && step !== "wrong" ? "ask.line" : "own.repair";
  return (
    <div className="own-word">
      <div className="hint" key={step}>
        <p className="cue" data-tone="do">
          {t(cue, { who: own.who, meant: word.roman })}
        </p>
        {/* The proof below shows the word too. */}
        {!slip && (
          <>
            <p className="say">{word.roman}</p>
            <p className="say-own" lang={htmlLang(own.lang)}>
              {word.text}
            </p>
          </>
        )}
      </div>
      {ear && ear.words.length > 1 && <EarStrip report={ear} open={slip ? ear.words.indexOf(slip) : -1} />}
      {ear && slip && <Proof word={slip} report={ear} />}
      {slip?.slip?.tip && <p className="tip">{slip.slip.tip}</p>}
      <Sounds audio={word.audio} busy={busy} hear={hear}>
        {clip && (
          <button
            type="button"
            className="ab-button"
            data-tone={doubt ? "unsure" : "wrong"}
            disabled={busy}
            onClick={() => void hear(clip)}
          >
            <Icon name="play" size={20} />
            {t(typeof clip === "string" ? "lab.said" : "ear.playYours")}
          </button>
        )}
      </Sounds>
    </div>
  );
}

interface WishesProps {
  lang: Lang;
  onLang: (l: Lang) => void;
  talk: ReturnType<typeof useTalk>;
  no: OwnNo | null;
  failed: boolean;
  retry: () => void;
  ask: (wish: string) => void;
  example: () => void;
  open: (c: Card) => void;
  onTap: () => void;
  onFile: (f: File) => void;
}

/** One question. The language of the street has a good first answer, so a spoken wish is all that it takes. */
function Wishes({ lang, onLang, talk, no, failed, retry, ask, example, open, onTap, onFile }: WishesProps) {
  const { state } = useGame();
  const { mic, wrong, noMic, rest } = talk;
  const [kept] = useState(cards);
  const [mine] = useState(() => lines().length);
  const busy = mic !== "off";
  const recorded = (
    <button type="button" className={rest ? "btn main wide" : "own-row"} disabled={busy} onClick={example}>
      <Icon name="play" size={20} />
      <span>
        <b>{t("own.example")}</b>
        <small>{t("own.exampleHow")}</small>
      </span>
    </button>
  );
  return (
    <main className="page sayit own">
      <PageTop title={t("page.talk")} />
      <h1>{t("own.title")}</h1>
      <p className="lead">{t("own.lead", { language: languageName(lang, state.ui) })}</p>
      <div className="lab">
        {!rest && <Letters lang={lang} label={t("say.to")} onPick={onLang} />}
        {no && (
          <p className="note" role="alert">
            {t(no === "harmful" ? "own.harm" : "own.no")}
          </p>
        )}
        {wrong && (
          <p className="note" role="alert">
            {wrong}
          </p>
        )}
        {failed && !busy && (
          <button type="button" className="btn wide" onClick={retry}>
            {t("trouble.again")}
          </button>
        )}
        {!rest && (
          <div className="controls">
            <span />
            {noMic ? <FileTalk mic={mic} onFile={onFile} /> : <TalkButton mic={mic} max={LINE.maxMs} label={t("own.tap")} onTap={onTap} />}
            <span>
              {(mic === "listening" || mic === "opening") && (
                <button type="button" className="side" onClick={talk.clear}>
                  <Icon name="close" />
                  {t("street.cancel")}
                </button>
              )}
            </span>
          </div>
        )}
        {rest ? (
          <Rest {...rest} first={recorded} />
        ) : (
          <section>
            <h2>{t("own.pick")}</h2>
            <ul className="own-list">
              {WISHES.map((key) => (
                <li key={key}>
                  <button type="button" className="own-row" disabled={busy} onClick={() => ask(t(key))}>
                    <Icon name="on" size={20} />
                    <span>{t(key)}</span>
                  </button>
                </li>
              ))}
              <li>{recorded}</li>
            </ul>
          </section>
        )}
        {kept.length + mine > 0 && (
          <section>
            <h2>{t("own.kept")}</h2>
            <ul className="own-list">
              {mine > 0 && (
                <li>
                  <button type="button" className="own-row" disabled={busy} onClick={() => openPage("talk", "lines")}>
                    <Icon name="list" size={20} />
                    <span>{t("lines.title")}</span>
                  </button>
                </li>
              )}
              {kept.map((c) => (
                <li key={c.talk.talk}>
                  <button type="button" className="own-row" disabled={busy} onClick={() => open(c)}>
                    <Icon name="check" size={20} />
                    <span>
                      <b>{c.talk.goal}</b>
                      <small>{languageName(c.talk.lang, state.ui)}</small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </main>
  );
}

/** Three lines to say, or to hold up to somebody. */
function Pocket({ card, recorded, again, rest, other, hear, drop }: { card: Card; recorded: boolean; again: () => void; rest?: (() => void) | undefined; other: () => void; hear: (sound: string, slow: boolean) => void; drop: () => void }) {
  const { talk, watch, ready, said } = card;
  const lang = htmlLang(talk.lang);
  const saved = watch.find((w) => w.fixed && w.practice && saves.how({ lang: talk.lang, meant: w.text }) === "kept");
  return (
    <main className="page own pocket-page">
      <PageTop title={t("page.talk")} />
      {recorded && <p className="own-tag">{t("own.recorded")}</p>}
      <h1>{ready ? t("own.ready") : said === undefined ? t("own.yours") : t("own.said", { n: said, of: 3 })}</h1>
      <p className="lead">{t("own.pocket", { role: talk.role })}</p>
      <ol className="pocket">
        {talk.lines.map((l) => (
          <li key={l.id}>
            <p className="pocket-own" lang={lang}>
              {l.text}
            </p>
            <p className="pocket-roman">{l.roman}</p>
            {l.meaning !== l.text && <p className="pocket-means">{l.meaning}</p>}
            {l.audio && (
              <div className="pocket-hear">
                {([false, true] as const).map((slow) => (
                  <button key={String(slow)} type="button" className="btn" onClick={() => hear(l.audio!, slow)}>
                    <Icon name="play" size={18} />
                    {t(slow ? "say.slow" : "say.hear")}
                  </button>
                ))}
              </div>
            )}
          </li>
        ))}
      </ol>
      {watch.length > 0 && (
        <section className="own-watch">
          <h2>{t("own.watch")}</h2>
          <ul>
            {watch.map((w) => (
              <li key={w.text}>
                <p>
                  {rich("own.not", {
                    meant: (
                      <strong className="right">
                        {w.roman} <span lang={lang}>{w.text}</span>
                      </strong>
                    ),
                    heard: (
                      <strong className="wrong">
                        {w.heardRoman} <span lang={lang}>{w.heard}</span>
                      </strong>
                    ),
                  })}
                </p>
                {w.meaning && w.heardMeaning && (
                  <p className="own-means">
                    {w.meaning} / {w.heardMeaning}
                  </p>
                )}
                <button type="button" className="round plain" aria-label={`${t("say.hear")}: ${w.roman}`} onClick={() => hear(w.audio, false)}>
                  <Icon name="sound" />
                </button>
              </li>
            ))}
          </ul>
          {saved && <p className="note">{t("saved.kept", { word: saved.roman })}</p>}
        </section>
      )}
      {!recorded && <p className="note">{t("own.device")}</p>}
      <div className="own-dock stack">
        <button type="button" className="btn main wide" onClick={rest ?? again}>
          {t(!rest ? "own.again" : said === 2 ? "own.sayLast" : "own.sayRest")}
        </button>
        <div className="own-more">
          <button type="button" className="link" onClick={other}>
            {t("own.other")}
          </button>
          {recorded ? (
            <button type="button" className="link" onClick={closePage}>
              {t("call.street")}
            </button>
          ) : (
            <button type="button" className="link" onClick={drop}>
              {t("own.forget")}
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
