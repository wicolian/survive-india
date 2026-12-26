import { useState } from "react";
import { MicError, type MicProblem } from "../audio/recorder";
import { TalkButton } from "../parts/TalkButton";
import { askTwice, linkOf, Refused, type State } from "./api";
import { Frame } from "./Frame";
import { MicHelp } from "./MicHelp";
import { speaker, tryMic } from "./sounds";

const PRIVACY = "/privacy/#rematch";

/** From the invitation to the first line: what it is and the yes, one question, and the microphone. */
export function Start({ code, onIn, onRefused }: { code: string; onIn: (state: State & { secret: string }) => void; onRefused: (e: Refused) => void }) {
  const [yes, setYes] = useState({ adult: false, keep: false, public: false });
  const [speaks, setSpeaks] = useState<boolean>();
  const [page, setPage] = useState<"yes" | "speaks" | "mic">("yes");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<MicProblem>();
  const [again, setAgain] = useState(false);

  const tick = (key: keyof typeof yes, text: string, note: string) => (
    <label className="rm-tick">
      <input type="checkbox" checked={yes[key]} onChange={(e) => setYes({ ...yes, [key]: e.target.checked })} />
      <span><b>{text}</b><small>{note}</small></span>
    </label>
  );

  if (problem) return <MicHelp problem={problem} link={linkOf(`/rematch/#c=${encodeURIComponent(code)}`)} onAgain={() => setProblem(undefined)} />;

  if (page === "yes") {
    const ready = yes.adult && yes.keep;
    return (
      <Frame
        title="Can you learn a Kannada sound in a day?"
        action={
          <>
            {!ready && <p className="rm-why" id="why">Tick the first two to go on.</p>}
            <button type="button" className="btn main wide" disabled={!ready} aria-describedby={ready ? undefined : "why"} onClick={() => setPage("speaks")}>Yes, I take part</button>
          </>
        }
      >
        <p>No Kannada needed. It takes <b>4 minutes now</b> and <b>2 minutes tomorrow</b>.</p>
        <p>You hear short sentences, and you say them. We record 6 today and 3 tomorrow. We want to know if our practice works, also if the answer is no.</p>
        <p>Who hears you: Koushik, who made this, and one or two people who speak Kannada. Sarvam, the company behind our speech check, gets the sound too. We ask for no name and no mail. <a className="text-link" href={PRIVACY}>More about your data</a></p>
        <div className="rm-ticks">
          {tick("adult", "I am 18 or older", "Needed")}
          {tick("keep", "Keep my recordings until 31 January 2027 for this test", "Needed. You can delete them at any time.")}
          {tick("public", "You may put my recordings on the public site, without my name", "Your choice. The test works without it.")}
        </div>
      </Frame>
    );
  }

  if (page === "speaks") {
    const pick = (v: boolean) => () => {
      setSpeaks(v);
      setPage("mic");
    };
    return (
      <Frame
        title="Do you speak one of these languages?"
        action={<><button type="button" className="btn wide" onClick={pick(false)}>No</button><button type="button" className="btn wide" onClick={pick(true)}>Yes, one of them</button></>}
        foot={<button type="button" className="link" onClick={() => setPage("yes")}>Back</button>}
      >
        <p><b>Kannada, Tamil, Telugu, Malayalam, Marathi, Gujarati, Odia, Punjabi, Konkani or Tulu.</b></p>
        <p>They have the sound that we test. You can take part with both answers. We only count them apart.</p>
      </Frame>
    );
  }

  const open = async () => {
    speaker.unlock();
    setBusy(true);
    setAgain(false);
    try {
      await tryMic();
      onIn(await askTwice<State & { secret: string }>("", "POST", "join", { code, ...yes, speaks }));
    } catch (e) {
      setBusy(false);
      if (e instanceof MicError) setProblem(e.problem);
      else if (e instanceof Refused && e.why !== "later") onRefused(e);
      else setAgain(true);
    }
  };
  return (
    <Frame
      title="Turn on your sound and the microphone"
      action={<TalkButton mic={busy ? "opening" : "off"} onTap={open} label="Tap, then allow the microphone" max={1} disabled={busy} />}
      foot={<button type="button" className="link" disabled={busy} onClick={() => setPage("speaks")}>Back</button>}
    >
      <p>A quiet room helps. The microphone is only on while you say a line.</p>
      {again && <p className="rm-wrong" role="alert">That did not work. Check your connection and tap again.</p>}
    </Frame>
  );
}
