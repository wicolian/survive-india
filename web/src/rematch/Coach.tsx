import { useRef, useState, type ReactNode } from "react";
import { WORD } from "../audio/endpoint";
import { MicError, type MicProblem } from "../audio/recorder";
import type { EarReport } from "../contract";
import { canMishear, inDoubt } from "../ear/doubt";
import type { Mic } from "../game/store";
import { httpTransport } from "../net/http";
import { HowHeard } from "../parts/HowHeard";
import { Icon } from "../parts/Icon";
import { TalkButton } from "../parts/TalkButton";
import line from "../site/literal/lines.json";
import { askTwice, linkOf, Refused, type State } from "./api";
import { Frame } from "./Frame";
import { Hear, usePlay } from "./Hear";
import { MicHelp } from "./MicHelp";
import { record, recorder } from "./sounds";

const PAIR = line[0]!;
/** The tip of content/tips for this sound. */
const TIP = "Curl your tongue tip back and flick it forward: it is an l from the middle of the mouth.";
const TODAY = 8;
/** Enough for a minute, and it holds the price of a person down. */
const TRIES = 5;
const net = httpTransport();

type Side = "right" | "slip";
/** The word, cut out of the two recordings of the home page. */
const cut = (side: Side) => {
  const [from, to] = PAIR.clips[side].word as [number, number];
  return { from: from - 0.04, to: to + 0.04 };
};
const VOICE = { right: "/literal/village-right.mp3", slip: "/literal/village-slip.mp3" };
const WORDS = [["right", PAIR.meant], ["slip", PAIR.heard]] as const;

interface Props { secret: string; onState: (s: State) => void; onRefused: (e: Refused) => void; foot: ReactNode }

/** The practice between before and after: hear both words, tell them apart, then say one with the real ear. */
export function Coach({ secret, onState, onRefused, foot }: Props) {
  const [page, setPage] = useState<"hear" | "which" | "say">("hear");
  const [heard, setHeard] = useState<Side[]>([]);
  // Which of the two sounds is played is a coin, thrown once.
  const [asked] = useState<Side>(() => (Math.random() < 0.5 ? "right" : "slip"));
  const [listened, setListened] = useState(false);
  const [picked, setPicked] = useState<Side>();
  const { now, play } = usePlay();

  if (page === "say") return <SayWord picked={picked === undefined ? null : picked === asked} secret={secret} onState={onState} onRefused={onRefused} foot={foot} />;

  if (page === "hear") {
    const both = heard.length === 2;
    return (
      <Frame
        at={4} of={TODAY} part="Practice" title="Two words, one small difference" foot={foot}
        action={<button type="button" className="btn main wide" disabled={!both} onClick={() => setPage("which")}>I heard both</button>}
      >
        <p>Tap each word. Play them as often as you like.</p>
        <div className="rm-pair">
          {WORDS.map(([side, w]) => (
            <button
              key={side} type="button" className="btn" data-on={now === side || undefined}
              onClick={async () => {
                if ((await play(side, VOICE[side], cut(side))) === "played") setHeard((h) => (h.includes(side) ? h : [...h, side]));
              }}
            >
              <Icon name={heard.includes(side) && now !== side ? "check" : "sound"} size={22} />
              <b>{w.roman}</b><small>{w.en}</small>
            </button>
          ))}
        </div>
        <p className="quiet">The big L is another sound than the small l. It is made in the middle of the mouth.</p>
      </Frame>
    );
  }

  const photo = asked === "right" ? "/listen/photo-village.mp3" : "/listen/photo-lizard.mp3";
  return (
    <Frame
      at={4} of={TODAY} part="Practice" title="Which word is in this sentence?" foot={foot}
      action={
        picked ? <button type="button" className="btn main wide" onClick={() => setPage("say")}>Now say it</button>
        : <Hear on={now === "photo"} label={listened ? "Hear it again" : "Tap to hear it"} onTap={async () => {
            if ((await play("photo", photo)) === "played") setListened(true);
          }} />
      }
    >
      <div className="rm-pair">
        {WORDS.map(([side, w]) => (
          <button
            key={side} type="button" className="btn" disabled={!listened || picked !== undefined} aria-pressed={picked === side}
            data-tone={picked && side === asked ? "right" : picked === side ? "wrong" : undefined}
            onClick={() => setPicked(side)}
          >
            <b>{w.roman}</b><small>{w.en}</small>
          </button>
        ))}
      </div>
      <p role="status">{picked ? (picked === asked ? "Yes, that is it." : `It was ${PAIR[asked === "right" ? "meant" : "heard"].roman}, ${PAIR[asked === "right" ? "meant" : "heard"].en}. Many people miss it at first.`) : "It says: There's a ... in this photo."}</p>
    </Frame>
  );
}

function SayWord({ picked, secret, onState, onRefused, foot }: Props & { picked: boolean | null }) {
  const [mic, setMic] = useState<Mic>("off");
  const [report, setReport] = useState<EarReport>();
  const [note, setNote] = useState("");
  const [problem, setProblem] = useState<MicProblem>();
  const [leaving, setLeaving] = useState(false);
  const count = useRef({ tries: 0, hits: 0 });
  const { now, play } = usePlay();

  const talk = async () => {
    if (mic === "listening") return recorder.finish();
    if (mic !== "off") return;
    setNote("");
    setMic("opening");
    try {
      const clip = await record(WORD, () => setMic("listening"));
      if (!clip) return setNote("We heard nothing. Tap and say it again.");
      setMic("sending");
      const said = await net.ear({ audio: clip.wav, text: PAIR.meant.own, lang: "kn-IN", ui: "en-IN" });
      count.current.tries++;
      if (said.words[0]?.verdict === "ok") count.current.hits++;
      setReport(said);
    } catch (e) {
      if (e instanceof MicError) setProblem(e.problem);
      else setNote("The ear did not answer. Try again, or go on without it.");
    } finally {
      setMic("off");
    }
  };

  const go = async () => {
    recorder.cancel();
    setLeaving(true);
    try {
      onState(await askTwice<State>(secret, "POST", "coached", { picked, ...count.current }));
    } catch (e) {
      setLeaving(false);
      if (e instanceof Refused && e.why === "closed") onRefused(e);
      else setNote("That did not work. Check your connection and tap again.");
    }
  };

  if (problem) return <MicHelp problem={problem} link={linkOf(`/rematch/#me=${secret}`)} onAgain={() => setProblem(undefined)} />;

  const word = report?.words[0];
  const sure = word?.verdict === "slip" && report && !canMishear(report) && !inDoubt(word);
  const other = word?.heardRoman === PAIR.heard.roman ? `${PAIR.heard.roman}, ${PAIR.heard.en}` : (word?.heardRoman ?? "something else");
  const left = TRIES - count.current.tries;
  return (
    <Frame
      at={5} of={TODAY} part="Practice" foot={foot} title={<>Say <b className="rm-word">{PAIR.meant.roman}</b>, {PAIR.meant.en}</>}
      action={
        <>
          {left > 0 && <TalkButton mic={mic} onTap={talk} label={report ? "Say it again" : "Tap and say the word"} sending="The ear listens" max={WORD.maxMs} disabled={leaving} />}
          <button type="button" className={left > 0 ? "btn wide" : "btn main wide"} disabled={leaving || mic !== "off"} onClick={go}>{report ? "Go on" : "Go on without it"}</button>
        </>
      }
    >
      <p>{TIP}</p>
      <button type="button" className="btn rm-model" data-on={now === "word" || undefined} disabled={mic !== "off"} onClick={() => void play("word", VOICE.right, cut("right"))}>
        <Icon name="sound" size={22} />Hear it
      </button>
      <div role="status">
        {note ? <p className="rm-wrong">{note}</p>
        : word && (
          <p className="rm-heard" data-tone={word.verdict === "ok" ? "right" : sure ? "wrong" : "unsure"}>
            {word.verdict === "ok" ? <>The ear heard <b>{PAIR.meant.roman}</b>, {PAIR.meant.en}.</>
            : word.verdict === "slip" ? <>{sure ? "The ear heard" : "It sounded like"} <b>{other}</b>. {left > 0 && "Try it with the tongue further back."}</>
            : <>The ear is not sure. {left > 0 && "Say it once more, close to the phone."}</>}
          </p>
        )}
      </div>
      {!note && report?.listens?.length ? <HowHeard word={word} report={report} /> : null}
    </Frame>
  );
}
