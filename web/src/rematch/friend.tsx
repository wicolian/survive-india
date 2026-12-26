import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { ask, hash, memory, Refused, type State } from "./api";
import { Coach } from "./Coach";
import { Done } from "./Done";
import { Frame } from "./Frame";
import { Later } from "./Later";
import { Say } from "./Say";
import { speaker } from "./sounds";
import { Start } from "./Start";
import "../styles/play.css";
import "./rematch.css";

type Page = { is: "opening" } | { is: "start"; code: string } | { is: "in"; secret: string; state: State } | { is: "closed" | "full" | "away" | "deleted" };

/** A private link comes in as #me=. It goes out of the address at once, so that nobody copies it from there by accident. */
function secretHere(): string | null {
  const given = hash("me");
  if (given) {
    memory.set("me", given);
    history.replaceState(null, "", "/rematch/");
  }
  return given || memory.get("me");
}

function Friend() {
  const [page, setPage] = useState<Page>({ is: "opening" });
  const [sure, setSure] = useState(false);

  const open = async () => {
    setPage({ is: "opening" });
    const secret = secretHere();
    const code = hash("c");
    try {
      if (secret) {
        try {
          return setPage({ is: "in", secret, state: await ask<State>(secret, "GET", "me") });
        } catch (e) {
          if (!(e instanceof Refused) || e.why !== "closed") throw e;
          memory.set("me", null);
        }
      }
      if (!code) return setPage({ is: "closed" });
      await ask(code, "POST", "open");
      setPage({ is: "start", code });
    } catch (e) {
      refused(e);
    }
  };
  const refused = (e: unknown) => setPage({ is: e instanceof Refused && (e.why === "closed" || e.why === "full") ? e.why : "away" });
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void open();
    // Another link, put into the same tab.
    addEventListener("hashchange", () => location.hash && void open());
  }, []);

  if (page.is === "opening") return <Frame title="One moment" />;
  if (page.is === "start")
    return (
      <Start
        code={page.code} onRefused={refused}
        onIn={({ secret, ...state }) => {
          memory.set("me", secret);
          setPage({ is: "in", secret, state });
        }}
      />
    );
  if (page.is === "closed")
    return (
      <Frame title="This page is by invitation" action={<a className="btn main wide" href="/">Try the game</a>}>
        <p>Did you get a link? Open it again from the message, or ask the person who sent it. The game is open to everybody.</p>
      </Frame>
    );
  if (page.is === "full")
    return (
      <Frame title="All places are taken" action={<a className="btn main wide" href="/">Try the game</a>}>
        <p>Thank you for coming. The game is open to everybody.</p>
      </Frame>
    );
  if (page.is === "away")
    return (
      <Frame title="We cannot reach the server" action={<button type="button" className="btn main wide" onClick={() => void open()}>Try again</button>}>
        <p>Check your connection. What you recorded is safe.</p>
      </Frame>
    );
  if (page.is !== "in")
    return (
      <Frame title="Everything is deleted" action={<a className="btn main wide" href="/">See the game</a>}>
        <p>Your recordings, and what the ear and the listeners said about them, are gone from our database. Its automatic backups lose them within 30 days, and we do not open those. Thank you for trying.</p>
      </Frame>
    );

  const { secret, state } = page;
  const onState = (next: State) => setPage({ is: "in", secret, state: next });
  const foot = <button type="button" className="link" onClick={() => setSure(true)}>Delete my recordings</button>;
  const all = { secret, state, onState, foot };
  return (
    <>
      {state.step === "coach" ? <Coach {...all} onRefused={refused} />
      : state.step === "wait" ? <Later {...all} />
      : state.step === "done" ? <Done {...all} />
      : <Say key={state.line!.id} {...all} onRefused={refused} />}
      {sure && <Delete secret={secret} onNo={() => setSure(false)} onGone={() => {
        speaker.stop();
        memory.set("me", null);
        memory.set("heard", null);
        setSure(false);
        setPage({ is: "deleted" });
      }} />}
    </>
  );
}

function Delete({ secret, onNo, onGone }: { secret: string; onNo: () => void; onGone: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const [how, setHow] = useState<"" | "busy" | "failed">("");
  useEffect(() => box.current?.showModal(), []);
  const go = async () => {
    setHow("busy");
    try {
      await ask(secret, "DELETE", "me");
      onGone();
    } catch (e) {
      // It is gone already, for example from another browser.
      if (e instanceof Refused && e.why === "closed") onGone();
      else setHow("failed");
    }
  };
  return (
    <dialog ref={box} className="rm-sure" aria-labelledby="sure" onCancel={onNo} onClose={onNo}>
      <h2 id="sure">Delete all your recordings?</h2>
      <p>This ends the test for you, and you cannot undo it.</p>
      {how === "failed" && <p className="rm-wrong" role="alert">That did not work. Try again.</p>}
      <button type="button" className="btn wide" autoFocus onClick={onNo}>Keep them</button>
      <button type="button" className="btn wide rm-danger" disabled={how === "busy"} onClick={go}>Delete everything</button>
    </dialog>
  );
}

createRoot(document.getElementById("rematch")!).render(<Friend />);
