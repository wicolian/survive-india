import { useEffect, type ReactNode } from "react";
import { Icon } from "../parts/Icon";
import { ask, sound, type Moment, type State } from "./api";
import { Frame } from "./Frame";
import { usePlay } from "./Hear";

const ROUNDS = [["before", "Before the practice"], ["after", "After the practice"], ["next_day", "The next day"]] as const;

/** What the ear thinks, as its opinion. The computer voice of another word is not a fault of the speaker. */
function opinion({ ear, word }: Moment): { tone: string; text: string } {
  const [own, near] = word === "village" ? ["haLLi, village", "halli, lizard"] : ["maNe, low stool", "mane, house"];
  if (!ear) return { tone: "none", text: "The ear is still listening" };
  if (ear.verdict === "ok") return { tone: "right", text: `The ear thinks: ${own}` };
  if (ear.verdict === "slip") {
    const other = ear.roman === near!.split(",")[0] ? near : (ear.roman ?? "another word");
    return ear.proof === "alone" ? { tone: "unsure", text: `The ear is not sure. Perhaps ${other}` } : { tone: "wrong", text: `The ear thinks: ${other}` };
  }
  return { tone: "unsure", text: ear.verdict === "unsure" ? "The ear is not sure" : "The ear could not hear it" };
}

/** The end: the same person at three moments, to play side by side. */
export function Done({ state, secret, onState, foot }: { state: State; secret: string; onState: (s: State) => void; foot: ReactNode }) {
  const { now, play } = usePlay();
  const clips = state.clips ?? [];
  const waiting = clips.some((c) => !c.ear);
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => void ask<State>(secret, "GET", "me").then(onState, () => {}), 6000);
    return () => clearTimeout(timer);
  }, [state]);

  const rows = (word: Moment["word"]) =>
    ROUNDS.map(([round, name]) => (
      <section key={round}>
        <h2>{name}</h2>
        <ul>
          {clips.filter((c) => c.round === round && c.word === word).map((c) => {
            const says = opinion(c);
            return (
              <li key={c.id}>
                <button type="button" className="rm-play" data-on={now === c.id || undefined} aria-label={`Play: ${c.roman}, ${c.en}`} onClick={() => void play(c.id, () => sound(secret, `clip/${c.id}`))}>
                  <Icon name={now === c.id ? "sound" : "play"} size={22} />
                </button>
                <span><b>{c.roman}</b><small data-tone={says.tone}>{says.text}</small></span>
              </li>
            );
          })}
        </ul>
      </section>
    ));

  return (
    <Frame title="Done. Listen to yourself on two days." foot={foot}>
      <p>Thank you! These are your sentences with haLLi, village. Can you hear a difference?</p>
      <div className="rm-moments">{rows("village")}</div>
      <details className="rm-more">
        <summary>The word that nobody practised: maNe</summary>
        <p>We compare it with haLLi. If both got better, it was not our practice.</p>
        <div className="rm-moments">{rows("stool")}</div>
      </details>
      <p className="quiet">The ear is a computer, and it makes mistakes. A person who speaks Kannada listens too, and does not know who or which day it is.</p>
      <p><a className="btn wide" href="/">See the game</a></p>
    </Frame>
  );
}
