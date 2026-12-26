import { useRef, useState, type ReactNode } from "react";
import { MicError, type MicProblem } from "../audio/recorder";
import type { Mic } from "../game/store";
import { TalkButton } from "../parts/TalkButton";
import { askTwice, linkOf, memory, Refused, type State } from "./api";
import { Frame } from "./Frame";
import { MicHelp } from "./MicHelp";
import { Hear, usePlay } from "./Hear";
import { record, recorder } from "./sounds";

/** At most 8 seconds, because the server keeps no longer one. */
const LINE = { silenceMs: 1300, patienceMs: 6000, maxMs: 8000 };
const TODAY = 8;

const PART = { before: "Before the practice", after: "After the practice", next_day: "The next day" };

/** One line: they hear it one time, and they say it. The help is the same before, after and the next day. There is no answer
 *  about how it was: that would be help too. */
export function Say({ state, secret, onState, onRefused, foot }: {
  state: State; secret: string; onState: (s: State) => void; onRefused: (e: Refused) => void; foot: ReactNode;
}) {
  const line = state.line!;
  const step = state.step as keyof typeof PART;
  const n = state.n!;
  const key = `${step} ${line.id}`;
  const [heard, setHeard] = useState(() => memory.get("heard") === key);
  const { now, play } = usePlay();
  const [mic, setMic] = useState<Mic>("off");
  const [note, setNote] = useState("");
  const [problem, setProblem] = useState<MicProblem>();
  const kept = useRef<Blob | null>(null);

  const hear = async () => {
    if (now) return;
    setNote("");
    const how = await play("line", line.audio);
    if (how === "failed" || how === "blocked") return setNote("We could not play it. Tap to try again.");
    if (how === "stopped") return;
    memory.set("heard", key);
    setHeard(true);
  };

  const send = async () => {
    setMic("sending");
    setNote("");
    try {
      onState(await askTwice<State>(secret, "POST", `say/${line.id}`, kept.current!));
    } catch (e) {
      setMic("off");
      if (e instanceof Refused && e.why === "closed") return onRefused(e);
      if (e instanceof Refused && e.why === "input") {
        kept.current = null;
        return setNote("That was too quiet or too short. Say it once more.");
      }
      setNote("It is not sent yet, and it is still here. Tap to send it again.");
    }
  };

  const talk = async () => {
    if (mic === "listening") return recorder.finish();
    if (mic !== "off") return;
    if (kept.current) return send();
    setMic("opening");
    setNote("");
    try {
      const clip = await record(LINE, () => setMic("listening"));
      if (!clip) {
        setMic("off");
        return setNote("We heard nothing. Tap and say it again.");
      }
      kept.current = clip.wav;
      await send();
    } catch (e) {
      setMic("off");
      if (e instanceof MicError) setProblem(e.problem);
    }
  };

  if (problem) return <MicHelp problem={problem} link={linkOf(`/rematch/#me=${secret}`)} onAgain={() => setProblem(undefined)} />;

  const at = step === "before" ? n + 1 : step === "after" ? n + 6 : n + 1;
  return (
    <Frame
      at={at} of={step === "next_day" ? state.of! : TODAY} part={PART[step]} foot={foot}
      title={heard ? "Now say it" : step === "next_day" && n === 0 ? "Welcome back. Three new sentences." : "Listen one time, then say it"}
      action={
        heard ? <TalkButton mic={mic} onTap={talk} label={kept.current ? "Send it again" : "Tap and say it"} sending="Saving" max={LINE.maxMs} />
        : <Hear on={now === "line"} label={now ? "Listen" : "Tap to hear it one time"} onTap={hear} />
      }
    >
      <p className="rm-line"><b>{line.roman}</b><span>{line.en}</span></p>
      <p className={note ? "rm-wrong" : "quiet"} role="status">{note || (heard ? "Say it as well as you can. You get no score." : "You can hear it only once, and read it as long as you like.")}</p>
    </Frame>
  );
}
