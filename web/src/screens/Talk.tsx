import { useEffect, useRef, useState } from "react";
import type { EarReport, Lang, Line, OwnNo, OwnPart, OwnPlace, OwnResult, OwnTalk, OwnTurn, OwnWord } from "../contract";
import { account } from "../account/api";
import { chime } from "../audio/chime";
import { LINE, WORD } from "../audio/endpoint";
import { useTalk } from "../ear/useTalk";
import { useGame } from "../game/live";
import { saves } from "../game/saves";
import { LONG_LINE } from "../game/store";
import { htmlLang, languageName, rich, t, type Key } from "../i18n";
import { NetError } from "../net/transport";
import { closePage, openPage, swapPage, usePart } from "../pages";
import { CapitalHint } from "../parts/CapitalHint";
import { OneWord } from "../parts/Correction";
import { useDrop } from "../parts/FilePick";
import { Icon } from "../parts/Icon";
import { Letters } from "../parts/Letters";
import { Remind } from "../parts/Remind";
import { Rest } from "../parts/Rest";
import { FileTalk, TalkButton } from "../parts/TalkButton";
import { comeTomorrow, keepLines, keepTalk, lines, toSay } from "../talk/lines";
import { talkLink } from "../talk/link";
import { Place } from "../talk/Place";
import { isMarket, sceneOf } from "../talk/scene";
import { Show } from "../talk/Show";
import { cards, dropCard, isReady, keepCard, pieces, saidAgain, stillOpen, type Card, type OpenWord } from "../talk/cards";
import { exampleWish, isExample, openExample, type Example } from "../talk/example";
import { notHeard } from "./EarSays";
import { Lines, SayIt } from "./Lines";
import { PageTop } from "./EarPage";

/** The same sound, slower. It is played on the phone, so nobody pays for a second one. */
const SLOW = 0.72;
/** The page asks for these three without a microphone. */
const WISHES = ["own.ex1", "own.ex2", "own.ex3"] as const satisfies readonly Key[];

type Wish = { audio: Blob } | { wish: string } | { ready: string };
/** What is known of the talk while it is being made. */
interface Making {
  role?: string;
  opening?: Line;
  place?: OwnPlace;
  goal?: string;
}

/** With no line said, "the others" are all of them. */
const sayKey = (missed: number): Key => (missed === 1 ? "own.sayLast" : missed === 2 ? "own.sayRest" : "own.again");

/** "#talk/lines": the lines of all talks, on another day. */
export const Talk = () => (usePart() === "lines" ? <Lines /> : <OwnTalkPage />);

/** "Practise your own talk": say which talk you need, have it with a person of the street, and keep the three lines. */
function OwnTalkPage() {
  const { game, state } = useGame();
  const part = usePart();
  const [stage, setStage] = useState<"wish" | "talk" | "listen" | "card" | "recall" | "word">("wish");
  const [linkGone, setLinkGone] = useState(false);
  const [suggested, setSuggested] = useState<string>();
  const [picked, setLang] = useState<Lang | null>(null);
  const lang = picked ?? state.scene?.lang ?? "kn-IN";
  const [no, setNo] = useState<OwnNo | null>(null);
  const [making, setMaking] = useState<Making>({});
  const [own, setOwn] = useState<OwnTalk | null>(null);
  const [turn, setTurn] = useState<OwnTurn | null>(null);
  const [result, setResult] = useState<OwnResult | null>(null);
  const [choosing, setChoosing] = useState(false);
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
  /** The words of this talk that did not pass yet. */
  const open = useRef<OpenWord[]>([]);

  const plays = useRef(0);
  const hear = async (sound: string | Blob | undefined, by: "person" | "helper" | "last" = "helper", rate = 1) => {
    if (!sound) return;
    const mine = ++plays.current;
    setTalking(by !== "helper");
    const how = await game.speaker.play(sound, { rate, ...(by !== "helper" ? { onLevel: (l: number) => face.current?.style.setProperty("--mouth", l.toFixed(2)) } : {}) });
    if (mine !== plays.current) return;
    setTalking(false);
    if (by === "last" && (how === "blocked" || how === "failed")) talk.setWrong(t("listen.failed"));
  };

  const make = async (wish: Wish, live: () => boolean, language = lang) => {
    setNo(null);
    setLinkGone(false);
    setFailed(null);
    setExample(null);
    setOwn(null);
    setTurn(null);
    setSpoke(null);
    setClip(null);
    setMaking({});
    open.current = [];
    setStage("talk");
    const got = (p: OwnPart) => {
      if (!live() || "talk" in p || "no" in p) return;
      setMaking((m) => ({ ...m, ...p }));
      if ("opening" in p) void hear(p.opening.audio, "person");
    };
    try {
      const made = await game.net.plan({ ...wish, lang: language, ui: state.ui }, undefined, got);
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
      if ("ready" in wish && e instanceof NetError && e.failure === "gone") return setLinkGone(true);
      if (e instanceof NetError && e.failure !== "audio" && e.failure !== "budget" && e.failure !== "gone") setFailed(wish);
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
    const done = cardOf(from, out, open.current);
    if (!isExample(from)) {
      keepCard(done);
      keepTalk(from, out.watch, open.current);
    }
    setCard(done);
    if (done.ready && !out.surprise) chime("good");
  };

  const answered = (from: OwnTalk, out: OwnTurn, live: () => boolean) => {
    // A word that was wrong, and right on the next try in the player's own voice, can come back on another day.
    const fixed = voice.current && turn?.word && out.watch.find((w) => w.text === turn.word?.text && w.fixed && w.practice);
    if (fixed && !isExample(from)) remember(fixed, from.lang);
    // Another sentence was no test of these words.
    if (out.ear && out.step !== "again" && out.step !== "aside") {
      const { word } = out;
      open.current = stillOpen(open.current, out.ear).map((o) => (o.text === word?.text ? { ...o, audio: word.audio, ...(word.meaning ? { meaning: word.meaning } : {}) } : o));
    }
    setTurn(out);
    if (out.npc) setSpoke(out.npc);
    if (out.over) finish(from, out);
    if (out.surprise) {
      const { audio } = out.surprise;
      setResult(null);
      setChoosing(false);
      game.speaker.fetch?.(audio);
      return hear(out.npc?.audio, "person").then(() => {
        if (!live()) return;
        setStage("listen");
        void hear(audio, "last");
      });
    }
    // With no listening step the recorded talk ends by itself. An own talk waits.
    return hear(out.npc?.audio, "person").then(() => live() && out.over && isExample(from) && setStage("card"));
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

  const choose = (choice: number) =>
    run(async (live) => {
      if (!turn?.surprise || choosing || (result && !result.retry)) return;
      setChoosing(true);
      try {
        const answer = example
          ? example.choose(choice, !!result)
          : await game.net.choose({ talk: result?.retry ?? turn.talk, choice, ui: state.ui });
        if (!live()) return;
        setResult(answer);
        if (answer.right) chime("good");
      } finally {
        if (live()) setChoosing(false);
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
    open.current = [];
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
    const early = turn?.over ? cardOf(own, turn, open.current) : { at: Date.now(), talk: own, watch: turn?.watch ?? [], ready: false, open: open.current };
    if (!example) {
      keepCard(early);
      keepLines(own.lang, early.open ?? []);
    }
    setCard(early);
    setStage("card");
  };

  const recall = () => {
    talk.clear();
    setStage("recall");
  };
  /** A line or a word of the card was said again, after the talk. */
  const said = (from: Card, line: string | null, report: EarReport, looked: boolean) => {
    const now = saidAgain(from, line, report, looked);
    keepCard(now);
    keepLines(now.talk.lang, now.open ?? []);
    setCard(now);
  };

  // Each stage begins at its top, also when a small phone has scrolled the one before.
  useEffect(() => {
    scrollTo(0, 0);
  }, [stage]);

  // Clear the fragment before opening the signed plan. A changed or expired seal
  // returns to the usual question without submitting a new wish.
  useEffect(() => {
    if (!part || part === "example" || part === "show") return;
    const link = talkLink(part);
    swapPage("talk");
    fresh();
    setSuggested(link?.wish);
    setLinkGone(!link);
    setFailed(null);
    if (!link) return;
    setLang(link.lang);
    const { ready } = link;
    if (ready) {
      const mine = talk.turn.current;
      void make({ ready }, () => mine === talk.turn.current, link.lang).catch((e) => {
        if (mine === talk.turn.current) talk.fail(e);
      });
    }
  }, [part]);

  // "#talk/example" opens the recorded talk, so another page can link to it.
  useEffect(() => {
    if (part !== "example") return;
    swapPage("talk");
    void watchExample();
  }, [part]);

  /** "#talk/show": one line of the card, for the other person to read. Back closes it. A link to it alone has no card to show. */
  const canShow = card !== null && (stage === "card" || stage === "wish");
  useEffect(() => {
    if (part === "show" && !canShow) swapPage("talk");
  }, [part, canShow]);
  const show = part === "show" && canShow && <Show talk={card.talk} close={closePage} />;
  const toShow = (c: Card) => {
    talk.clear();
    game.speaker.stop();
    setCard(c);
    openPage("talk", "show");
  };

  const now = stage === "talk" ? line : (c: { wav: Blob }, live: () => boolean) => make({ audio: c.wav }, live);
  const onFile = (f: File) => {
    voice.current = false;
    talk.file(f, now);
  };
  const onTap = () => {
    voice.current = true;
    talk.tap(now, stage === "talk" && turn?.word ? WORD : LINE);
  };
  useDrop(mic === "off" && !rest && !example && (stage === "wish" || (stage === "talk" && own !== null && !turn?.surprise)) ? onFile : null);

  if ((stage === "recall" || stage === "word") && card) return <Again card={card} words={stage === "word"} said={(line, report, looked) => said(card, line, report, looked)} done={() => setStage("card")} />;

  if (stage === "card" && card)
    return (
      <>
        <Pocket
          card={card}
          show={() => toShow(card)}
          recorded={example !== null}
          again={again}
          rest={turn?.over && turn.missed?.length ? sayMissed : undefined}
          recall={recall}
          word={() => (talk.clear(), setStage("word"))}
          other={fresh}
          hear={(s, slow) => (game.speaker.unlock(), void hear(s, "helper", slow ? SLOW : 1))}
          drop={() => (dropCard(card), fresh())}
        />
        {show}
      </>
    );

  if (stage === "wish")
    return (
      <>
        <Wishes
          linkGone={linkGone}
          suggested={suggested}
          lang={lang}
          onLang={(l) => (talk.clear(), setNo(null), setLang(l))}
          talk={talk}
          no={no}
          failed={failed !== null}
          retry={() => failed && void run((live) => make(failed, live))}
          ask={(wish) => void run((live) => make({ wish }, live))}
          example={() => void watchExample()}
          open={(c) => (talk.clear(), setCard(c), setStage("card"))}
          show={toShow}
          onTap={onTap}
          onFile={onFile}
        />
        {show}
      </>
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
  const listening = stage === "listen" && turn?.surprise;
  const happy = turn?.surprise ? listening && result?.right : turn?.over && !missed.length;
  const mood = turn?.word ? "confused" : happy ? "happy" : "idle";
  const at = Math.min(turn?.at ?? 0, 2);
  const cards = (
    <button type="button" className="btn main wide" onClick={toCard}>
      {t("own.card")}
    </button>
  );
  /** The one thing to do after the last line, and the card below it. */
  const last = missed.length ? { label: t(sayKey(missed.length)), act: sayMissed } : own && hidden(own) ? { label: t("recall.go"), act: recall } : null;
  const scene = (
    <>
      <Corner at={face} npc={mic === "listening" || learner ? "listening" : talking ? "talking" : mood} place={own?.place ?? making.place ?? "home"} about={own ?? making} lang={own?.lang ?? lang} city={own?.city} />
      <header className="top on-street">
        <button type="button" className="round" aria-label={t("back")} onClick={own && turn ? toCard : fresh}>
          <Icon name="close" />
        </button>
        {example && <p className="own-tag">{t("own.recorded")}</p>}
      </header>
      <div className="caption on-street">
        {role && <span className="caller">{role}</span>}
        {!listening && <Reply key={npc.text} npc={npc} lang={own?.lang ?? lang} brief={example !== null} hear={() => void hear(npc.audio, "person")} />}
      </div>
    </>
  );
  if (listening) return (
    <main className="play phone own" data-stage="talk">
      {scene}
      <LastChoice
        surprise={listening}
        result={result}
        busy={choosing}
        error={wrong}
        hear={async (sound, _, rate) => {
          talk.setWrong(null);
          game.speaker.unlock();
          await hear(sound, "last", rate);
        }}
        choose={choose}
        done={toCard}
      />
    </main>
  );
  return (
    <main className="play phone own" data-stage="talk">
      {scene}
      <section className="sheet street" data-review={word ? true : undefined}>
        <div className="sheet-body">
          {!own ? (
            <Writing />
          ) : turn?.over ? (
            <div className="hint">
              <p className="say">{example ? t("own.they") : t("own.said", { n: 3 - missed.length, of: 3 })}</p>
              {turn.ear && notHeard(turn.ear) && <p className="note">{notHeard(turn.ear)}</p>}
            </div>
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
          ) : turn?.surprise ? (
            <button type="button" className="link own-cancel" onClick={toCard}>
              {t("own.skip")}
            </button>
          ) : example ? (
            turn?.over ? (
              <button type="button" className="btn main wide" onClick={fresh}>
                {t("own.now")}
              </button>
            ) : (
              <button type="button" className="btn wide own-pause" onClick={paused ? () => void goOn() : pause}>
                <Icon name={paused ? "play" : "pause"} size={20} />
                {t(paused ? "own.goOn" : "own.pause")}
              </button>
            )
          ) : rest ? (
            <Rest {...rest} first={cards} />
          ) : turn?.over ? (
            last ? (
              <>
                <button type="button" className="btn main wide" onClick={last.act}>
                  {last.label}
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
function cardOf(talk: OwnTalk, { watch, missed = [] }: OwnTurn, open: OpenWord[]): Card {
  return { at: Date.now(), talk, watch, open, ready: !missed.length, ...(missed.length ? { said: 3 - missed.length } : {}) };
}

/** A reader of the language of the talk has the line itself as its meaning, so there is nothing to hide. */
const hidden = ({ lines }: OwnTalk) => lines.every((l) => l.meaning && l.meaning !== l.text);

/** The end of a talk: its three lines with only the meaning on the screen, or each word that is still open. */
function Again({ card, words, said, done }: { card: Card; words: boolean; said: (line: string | null, report: EarReport, looked: boolean) => void; done: () => void }) {
  const { talk } = card;
  const [at, setAt] = useState(0);
  // A word that is right leaves the card, so the list is made once.
  const [todo] = useState(() => toSay(card, words));
  const now = todo[at]!;
  return (
    <main className="page sayit own lines-page">
      <PageTop title={words ? tryWords(todo) : t("recall.go")} back={done} />
      <SayIt
        key={at}
        line={now}
        n={at + 1}
        of={todo.length}
        open={words}
        next={() => (at + 1 < todo.length ? setAt(at + 1) : done())}
        side={{ icon: "list", label: t("own.card"), onTap: done }}
        praise={(looked) => (words ? t("own.fixed", { word: now.roman }) : t(looked ? "recall.looked" : "recall.right"))}
        heard={(report, looked) => said(words ? null : talk.lines[at]!.id, report, looked)}
        resting={
          <button type="button" className="btn main wide" onClick={done}>
            {t("own.card")}
          </button>
        }
      />
    </main>
  );
}

const tryWords = (open: { roman: string }[]) => (open.length > 1 ? t("recall.tryAll", { n: open.length }) : t("recall.try", { word: open[0]!.roman }));

/** What the person says. A small phone has room for one line of it, and a tap opens the rest. `brief`: the recorded talk shows only
 *  the meaning, because the line of the learner stands below it. A tap shows the line itself too. */
function Reply({ npc, lang, brief, hear }: { npc: Line; lang: Lang; brief: boolean; hear: () => void }) {
  const [open, setOpen] = useState(false);
  const other = npc.meaning && npc.meaning !== npc.text;
  return (
    <button type="button" data-long={npc.text.length > LONG_LINE || undefined} data-open={open || undefined} aria-live="polite" onClick={() => (setOpen(!open), hear())}>
      {!(brief && other && !open) && (
        <span className="caption-line" lang={htmlLang(lang)}>
          {npc.text}
        </span>
      )}
      {other && <span className="caption-means">{npc.meaning}</span>}
    </button>
  );
}

function remember(w: OwnWord, lang: Lang) {
  const slip = {
    lang, meant: w.text, heard: w.heard ?? "", meantRoman: w.roman, heardRoman: w.heardRoman ?? "",
    ...(w.meaning ? { meantMeaning: w.meaning } : {}), ...(w.heardMeaning ? { heardMeaning: w.heardMeaning } : {}),
  };
  saves.write(() => account.addSlips({ slips: [slip], right: [{ lang, meant: w.text }] }), [{ lang, meant: w.text }]);
}

/** The person of this language, in the place of their role. */
function Corner({ at, npc, place, about, lang, city }: { at: React.RefObject<HTMLDivElement | null>; npc: string; place: OwnPlace; about: { role?: string; goal?: string }; lang: Lang; city?: string | undefined }) {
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
      <Place place={sceneOf({ ...about, place })} market={isMarket(about)} city={city ?? state.scenes?.find((s) => s.lang === lang)?.city} />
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

function Sounds({ audio, busy, hear }: { audio?: string | undefined; busy: boolean; hear: Hear }) {
  return (
    <div className="ab">
      {audio && (
        <>
          <button type="button" className="ab-button" data-tone="right" disabled={busy} onClick={() => void hear(audio)}>
            <Icon name="play" size={20} />
            {t("say.hear")}
          </button>
          <button type="button" className="ab-button" data-tone="unsure" disabled={busy} onClick={() => void hear(audio, "helper", SLOW)}>
            <Icon name="play" size={20} />
            {t("say.slow")}
          </button>
        </>
      )}
    </div>
  );
}

interface LastChoiceProps {
  surprise: NonNullable<OwnTurn["surprise"]>;
  result: OwnResult | null;
  busy: boolean;
  error: string | null;
  hear: Hear;
  choose: (choice: number) => void;
  done: () => void;
}

/** The speaker stays in the scene. There is nothing to read back until the visitor acts. */
function LastChoice({ surprise, result, busy, error, hear, choose, done }: LastChoiceProps) {
  const finished = result && !result.retry;
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, [result]);
  return (
    <section className="sheet street own-choice" aria-labelledby="own-question">
      <div className="sheet-body">
        <div className="hint own-line">
          <h1 className="say" id="own-question" ref={heading} tabIndex={-1} aria-describedby={finished ? "own-meaning" : undefined} data-tone={result?.right ? "right" : undefined}>
            {result ? (result.right ? t("own.gotIt") : result.consequence) : t("own.do")}
          </h1>
          {finished && <p id="own-meaning" className="say-means"><q>{result.meaning}</q></p>}
          <Sounds audio={surprise.audio} busy={busy} hear={hear} />
          {error && <p className="note" role="alert">{error}</p>}
        </div>
      </div>
      <div className="dock" aria-busy={busy}>
        {finished ? (
          <button type="button" className="btn main wide" onClick={done}>
            {t("own.card")}
          </button>
        ) : (
          <>
            {result && <p className="cue">{t("own.onceMore")}</p>}
            {surprise.actions.map((action, i) => (
              <button type="button" className="btn wide" key={i} disabled={busy} onClick={() => choose(i)}>
                {action}
              </button>
            ))}
            <button type="button" className="link own-cancel" onClick={done}>
              {t("own.skip")}
            </button>
          </>
        )}
      </div>
    </section>
  );
}

/** The line to say now, and one word about the line before it. `hear` is not there in the recorded talk: it plays by itself. */
function NextLine({ own, turn, at, busy, hear }: { own: OwnTalk; turn: OwnTurn | null; at: number; busy: boolean; hear?: Hear | undefined }) {
  const line = own.lines[at]!;
  /** The recorded talk moves on by itself, so it shows few things: how the line sounds, and what it means. */
  const brief = !hear && line.meaning !== line.text;
  const ear = turn?.ear;
  const missed = turn?.step === "again";
  const clear = turn?.step === "goes" && ear && ear.words.every((w) => w.verdict === "ok");
  const about = missed ? t("own.part") : turn?.step === "aside" ? t("own.aside") : clear ? t(ear.words.length > 1 ? (hear ? "own.clear" : "own.they") : "own.fixed", { word: ear.words[0]!.meantRoman }) : ear && notHeard(ear);
  return (
    <div className="hint own-line" key={at}>
      {about && (
        <p className="own-about" role="status" data-tone={clear ? "right" : undefined}>
          {clear && <Icon name="check" size={18} />}
          {about}
        </p>
      )}
      {!(brief && about) && <p className="cue">{t("own.of", { n: at + 1, of: own.lines.length })}</p>}
      <p className="say">{line.roman}</p>
      {!brief && (
        <>
          <CapitalHint text={line.roman} />
          <p className="say-own" lang={htmlLang(own.lang)}>
            {line.text}
          </p>
        </>
      )}
      {line.meaning !== line.text && <p className="say-means">{line.meaning}</p>}
      {hear && <Sounds audio={line.audio} busy={busy} hear={hear} />}
      {own.topic !== "other" && <p className="note">{t("own.words")}</p>}
    </div>
  );
}

interface WishesProps {
  linkGone: boolean;
  suggested?: string;
  lang: Lang;
  onLang: (l: Lang) => void;
  talk: ReturnType<typeof useTalk>;
  no: OwnNo | null;
  failed: boolean;
  retry: () => void;
  ask: (wish: string) => void;
  example: () => void;
  open: (c: Card) => void;
  show: (c: Card) => void;
  onTap: () => void;
  onFile: (f: File) => void;
}

/** One question. The language of the street has a good first answer, so a spoken wish is all that it takes. */
function Wishes({ linkGone, suggested, lang, onLang, talk, no, failed, retry, ask, example, open, show, onTap, onFile }: WishesProps) {
  const { state } = useGame();
  const { mic, wrong, noMic, rest } = talk;
  const [kept] = useState(cards);
  const [mine] = useState(() => lines().length);
  const busy = mic !== "off";
  const recorded = (
    <button type="button" className={rest ? "btn main wide" : "own-row"} disabled={busy} onClick={example}>
      <Icon name="play" size={20} />
      <span>
        <b>
          {t("own.example")}
          {lang !== "kn-IN" && ` (${languageName("kn-IN", state.ui)})`}
        </b>
        <small>{t("own.exampleHow")}</small>
      </span>
    </button>
  );
  return (
    <main className="page sayit own">
      <PageTop title={t("page.talk")} />
      {linkGone && <p className="note" role="alert">{t("own.linkGone")}</p>}
      <h1>{t("own.title")}</h1>
      <p className="lead">{t("own.lead", { language: languageName(lang, state.ui) })}</p>
      <div className="lab">
        {!rest && <Letters lang={lang} label={t("say.to")} onPick={onLang} />}
        {suggested && !rest && (
          <button type="button" className="own-row" disabled={busy} onClick={() => ask(suggested)}>
            <Icon name="on" size={20} />
            <bdi style={{ overflowWrap: "anywhere" }}>{suggested}</bdi>
          </button>
        )}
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
                <li key={c.talk.talk} className="own-kept">
                  <button type="button" className="own-row" disabled={busy} onClick={() => open(c)}>
                    <Icon name="check" size={20} />
                    <span>
                      <b>{c.talk.goal}</b>
                      <small>{languageName(c.talk.lang, state.ui)}</small>
                    </span>
                  </button>
                  <button type="button" className="round plain" disabled={busy} aria-label={`${t("own.show")}: ${c.talk.goal}`} onClick={() => show(c)}>
                    <Icon name="show" />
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
interface PocketProps {
  card: Card;
  show: () => void;
  recorded: boolean;
  again: () => void;
  rest?: (() => void) | undefined;
  recall: () => void;
  word: () => void;
  other: () => void;
  hear: (sound: string, slow: boolean) => void;
  drop: () => void;
}

function Pocket({ card, show, recorded, again, rest, recall, word, other, hear, drop }: PocketProps) {
  const { talk, ready, said, without, open = [] } = card;
  const bold = isReady(card);
  const count = without && t("recall.n", { n: without.length, of: 3 });
  const unclear = open[0];
  const many = open.length > 1;
  // One open word says above what it sounded like. With more of them this list says it.
  const watch = many ? card.watch : card.watch.filter((w) => w.text !== unclear?.text);
  const line = (text: string, of: "text" | "roman") =>
    many ? pieces(text, open.map((o) => o[of])).map((p, i) => (p.open ? <mark key={i}>{p.text}</mark> : p.text)) : text;
  const tomorrow = !recorded && comeTomorrow(talk.lang, [...talk.lines, ...open].map((l) => l.text));
  /** One thing to do next: what was not said yet, then the lines without looking, then the word that is open. */
  const next = recorded
    ? { label: t("own.now"), act: other }
    : rest
      ? { label: t(sayKey(3 - (said ?? 0))), act: rest }
      : ready && !without && hidden(talk)
        ? { label: t("recall.go"), act: recall }
        : unclear
          ? { label: tryWords(open), act: word }
          : { label: t("own.again"), act: again };
  const lang = htmlLang(talk.lang);
  const saved = watch.find((w) => w.fixed && w.practice && saves.how({ lang: talk.lang, meant: w.text }) === "kept");
  return (
    <main className="page own pocket-page">
      <PageTop title={t("page.talk")} />
      {recorded && <p className="own-tag">{t("own.recorded")}</p>}
      <h1>{recorded ? t("own.theirs") : bold ? t("own.ready") : (count ?? (ready || said !== undefined ? t("own.said", { n: said ?? 3, of: 3 }) : t("own.yours")))}</h1>
      {bold && <p className="lead">{count}</p>}
      {unclear && (
        <p className="lead">
          {many ? rich("own.open", { words: <b>{open.map((o) => o.roman).join(", ")}</b> }) : unclear.heard ? rich("own.not", { meant: <b>{unclear.roman}</b>, heard: unclear.heardRoman }) : t("ear.notHeard", { word: unclear.roman })}
        </p>
      )}
      {tomorrow && (
        <div className="own-tomorrow">
          <p className="note">{t("recall.tomorrow")}</p>
          <Remind />
        </div>
      )}
      <button type="button" className="btn wide own-show" onClick={show}>
        <Icon name="show" size={20} />
        {t("own.show")}
      </button>
      <ol className="pocket">
        {talk.lines.map((l) => (
          <li key={l.id}>
            <p className="pocket-own" lang={lang}>
              {line(l.text, "text")}
            </p>
            <p className="pocket-roman">{line(l.roman, "roman")}</p>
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
      {!recorded && (
        <>
          <p className="note">
            {t("own.pocket", { role: talk.role })}
            <br />
            {t("own.device")}
          </p>
          <button type="button" className="link own-forget" onClick={drop}>
            {t("own.forget")}
          </button>
        </>
      )}
      <div className="own-dock stack">
        <button type="button" className="btn main wide" onClick={next.act}>
          {next.label}
        </button>
        <div className="own-more">
          {next.act !== again && (
            <button type="button" className="link" onClick={again}>
              {t(recorded ? "watch.again" : "own.again")}
            </button>
          )}
          {!recorded && (
            <button type="button" className="link" onClick={other}>
              {t("own.other")}
            </button>
          )}
          {recorded && (
            <button type="button" className="link" onClick={closePage}>
              {t("call.street")}
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
