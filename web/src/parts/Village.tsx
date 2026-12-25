import { useEffect, useRef, useState } from "react";
import { createSpeaker, type Speaker } from "../audio/speaker";
import { Icon } from "./Icon";
import village from "../../../packages/strict-ear/examples/clips/village.wav?url";
import lizard from "../../../packages/strict-ear/examples/clips/lizard.wav?url";
import "./village.css";

// Same speaker and sentence, only the second word changes. See examples/clips/README.md.
const clips = { village, lizard };
type Word = keyof typeof clips;
const key = "street.listen.kn.village.v1";
type Result = "learned" | "practice";
let inMemory: Result | null = null;
function result() {
  try {
    const saved = localStorage.getItem(key);
    if (saved === "learned" || saved === "practice") return saved;
  } catch { /* Private browsing can block storage. */ }
  return inMemory;
}

export function Village({ onOpen }: { onOpen?: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const speaker = useRef<Speaker | null>(null);
  const [score, setScore] = useState(result);
  const [word, setWord] = useState<Word>("village");
  const [audio, setAudio] = useState<"playing" | "ready" | "failed">("playing");
  const [guess, setGuess] = useState<Word | null>(null);
  const attempt = useRef(0);
  const stop = () => {
    attempt.current++;
    speaker.current?.stop();
  };
  useEffect(() => stop, []);

  async function hear(which: Word) {
    const id = ++attempt.current;
    const voice = speaker.current ??= createSpeaker();
    voice.unlock();
    setAudio("playing");
    const played = await voice.play(clips[which]);
    if (id === attempt.current) setAudio(played === "played" ? "ready" : "failed");
  }

  function open() {
    onOpen?.();
    const next = Math.random() < 0.5 ? "village" : "lizard";
    setWord(next);
    setGuess(null);
    dialog.current?.showModal();
    void hear(next);
  }

  function choose(answer: Word) {
    if (guess || audio !== "ready") return;
    setGuess(answer);
    // A replay after feedback is practice. A skip or failed clip gives no answer and changes nothing.
    if (result()) return;
    inMemory = answer === word ? "learned" : "practice";
    setScore(inMemory);
    try { localStorage.setItem(key, inMemory); } catch { /* Keep the result in this tab. */ }
  }

  return (
    <>
      <button type="button" className="btn main" aria-haspopup="dialog" onClick={open}>
        <Icon name="sound" size={20} /> {score ? "Practise village and lizard" : "Find “village” in a new sentence"}
      </button>
      {score === "learned" && <small className="learned">Learned on this device. Village or lizard by ear.</small>}
      <dialog className="village" ref={dialog} aria-labelledby="village-title" onClose={stop}>
        <h2 id="village-title">Which word did you hear?</h2>
        <p>Listen to a new Kannada sentence.</p>
        <button className="btn" type="button" disabled={audio === "playing"} onClick={() => void hear(word)}>
          <Icon name="sound" /> {audio === "playing" ? "Playing the line..." : "Hear it again"}
        </button>
        {audio === "failed" && <p role="alert">The clip did not play. Try again or skip it.</p>}
        <div>
          {(["village", "lizard"] as const).map((option) => (
            <button className="btn" type="button" key={option} aria-pressed={guess === option}
              disabled={audio !== "ready" || guess !== null} onClick={() => choose(option)}>
              {option === "village" ? "Village" : "Lizard"}
            </button>
          ))}
        </div>
        <p role="status">
          {guess ? <>
            <b>{guess === word ? "Right!" : "Listen again."}</b>{" "}
            {word === "village" ? "haLLi means village." : "halli means lizard."} Curl your tongue back for the LL in haLLi.
            {score === "learned" && guess === word && " Learned by ear on this device."}
          </> : "Free listening check. No mic. Only your first answer counts on this device."}
        </p>
        <button type="button" className="btn" onClick={() => dialog.current?.close()}>{guess ? "Done" : "Not sure, skip"}</button>
      </dialog>
    </>
  );
}
