import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { ask, askTwice, hash, Refused, sound, type Item, type Judging, type Says } from "./api";
import { Frame } from "./Frame";
import { Hear, usePlay } from "./Hear";
import { Icon } from "../parts/Icon";
import "../styles/play.css";
import "./rematch.css";

const WORDS = {
  village: { meant: ["ಹಳ್ಳಿ", "village"], near: ["ಹಲ್ಲಿ", "lizard"] },
  stool: { meant: ["ಮಣೆ", "low stool"], near: ["ಮನೆ", "house"] },
} as const;

/** One clip after the other. The page knows no person, no day and no score, because the server does not send them. */
function Judge() {
  const [key] = useState(() => hash("k"));
  const [state, setState] = useState<Judging>();
  const [why, setWhy] = useState<"" | "closed" | "later">("");
  const [started, setStarted] = useState(false);
  /** The clip of the last answer, to change it. */
  const [last, setLast] = useState<Item | null>(null);
  const [again, setAgain] = useState<Item | null>(null);
  const [ready, setReady] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const { now, play } = usePlay();
  const kept = useRef(new Map<string, Promise<Blob>>());

  const load = () => {
    setWhy("");
    ask<Judging>(key, "GET", "judge").then(setState, (e) => setWhy(e instanceof Refused && e.why === "closed" ? "closed" : "later"));
  };
  useEffect(load, []);

  const item = again ?? state?.item ?? null;
  const clip = (i: Item) => {
    let hit = kept.current.get(i.id);
    if (!hit) {
      hit = sound(key, `judge/${i.id}`);
      hit.catch(() => kept.current.delete(i.id));
      // Two are enough: this one and the one before.
      if (kept.current.size > 2) kept.current.delete(kept.current.keys().next().value!);
      kept.current.set(i.id, hit);
    }
    return hit;
  };
  const line = async (i: Item) => {
    setNote("");
    const how = await play(`line ${i.id}`, () => clip(i));
    if (how === "played") setReady(i.id);
    if (how === "failed") setNote("We could not play it. Tap to try again.");
  };

  if (why === "closed" || !key)
    return <Frame title="This page is by invitation"><p>Open the link again from the message.</p></Frame>;
  if (why === "later")
    return <Frame title="We cannot reach the server" action={<button type="button" className="btn main wide" onClick={load}>Try again</button>}><p>Your answers are safe.</p></Frame>;
  if (!state) return <Frame title="One moment" />;
  if (!item)
    return (
      <Frame title="All done. Thank you!" foot={last && <button type="button" className="link" onClick={() => setAgain(last)}>Change my last answer</button>}>
        <p>You answered {state.done} of {state.of}. If more recordings come, this link shows them.</p>
      </Frame>
    );
  if (!started)
    return (
      <Frame
        title="Which word do you hear?"
        action={<button type="button" className="btn main wide" onClick={() => { setStarted(true); void line(item); }}>{state.done ? "Go on" : "Start"}</button>}
      >
        <p>You hear {state.of - state.done} short Kannada sentences, from people and from computer voices. For each one, tell us which word you hear.</p>
        <p>Say what you hear, not what the person wanted to say. Play it as often as you like. Some come twice.</p>
        <p className="quiet">You can stop at any time. The same link goes on where you stopped.</p>
      </Frame>
    );

  const words = WORDS[item.word];
  const say = async (says: Says) => {
    setBusy(true);
    setNote("");
    try {
      const next = await askTwice<Judging>(key, "POST", "judge", { item: item.id, says });
      setLast(item);
      setAgain(null);
      setState(next);
      if (next.item) void line(next.item);
    } catch (e) {
      if (e instanceof Refused && e.why === "closed") load();
      else setNote("Your answer is not saved. Tap it again.");
    } finally {
      setBusy(false);
    }
  };
  const answer = (says: Says, [own, en]: readonly [string, string]) => (
    <button type="button" className="btn" disabled={busy || ready !== item.id} onClick={() => void say(says)}>
      {own && <b lang="kn">{own}</b>}<small>{en}</small>
    </button>
  );
  // The two words change their places from clip to clip, but not when the same clip is played again.
  const pair = [answer("meant", words.meant), answer("near", words.near)];
  if (parseInt(item.id.slice(-1), 16) % 2) pair.reverse();
  const cut = item.cut;
  return (
    <Frame
      at={again ? state.done : state.done + 1} of={state.of} title="Which word do you hear?"
      action={<div className="rm-pair">{pair[0]}{pair[1]}{answer("neither", ["", "Neither"])}{answer("unsure", ["", "I cannot tell"])}</div>}
      foot={last && !again && <button type="button" className="link" disabled={busy} onClick={() => { setAgain(last); setReady(last.id); }}>Change my last answer</button>}
    >
      <Hear on={now.startsWith("line")} label={ready === item.id ? "Play the sentence again" : "Play the sentence"} onTap={() => void line(item)} />
      {cut && (
        <button type="button" className="btn rm-model" data-on={now.startsWith("word") || undefined} onClick={() => void play(`word ${item.id}`, () => clip(item), { from: Math.max(0, cut[0] - 0.08), to: cut[1] + 0.08 })}>
          <Icon name="sound" size={22} />Only the word
        </button>
      )}
      <p className="rm-wrong" role="status">{note}</p>
    </Frame>
  );
}

createRoot(document.getElementById("rematch")!).render(<Judge />);
