import { useEffect, useState } from "react";
import { account, type Me } from "./api";
import { Dialog } from "./Dialog";
import { Note } from "./Note";
import { canSave, useTask } from "./use";
import "./keep.css";

type Account = Extract<Me, { who: "account" }>;

/** After a good ride, over the receipt: "Keep this ride?" One tap, then the phone asks for the face or the finger. */
export default function SaveProgress({ onClose }: { onClose: (saved: boolean) => void }) {
  const { busy, wrong, run } = useTask();
  const [saved, setSaved] = useState<Account | null>(null);
  const [here, setHere] = useState(false);

  // Saved in another tab, or signed in meanwhile: say so, and do not ask again.
  useEffect(() => {
    let gone = false;
    account.me().then(
      (me) => {
        if (gone || me.who !== "account") return;
        setHere(true);
        setSaved(me);
      },
      () => {}, // The button tells what is wrong when somebody uses it.
    );
    return () => {
      gone = true;
    };
  }, []);

  const go = (how: "save" | "signIn") => run(how, how, async () => setSaved(await account[how]()));
  const signInFirst = wrong?.door === "signIn";

  if (saved)
    return (
      <Dialog title={here ? "Your progress is saved" : saved.merged ? "Welcome back" : "Saved"} onClose={() => onClose(true)}>
        <p>
          {saved.merged ? "This ride is now with your other rides. " : ""}
          Your rides and the words to practise wait for you on My progress.
        </p>
        {saved.passkeys.every((p) => !p.synced) && (
          <p className="keep-small">Only this device can open them. On My progress you can add a second way in, for the day that you lose it.</p>
        )}
        <div className="keep-acts wide">
          <button type="button" className="btn main" onClick={() => onClose(true)}>
            Back to the ride
          </button>
          <a className="btn" href="/account/">
            Open My progress
          </a>
        </div>
      </Dialog>
    );

  if (!canSave())
    return (
      <Dialog title="Your ride stays here for 30 days" onClose={() => onClose(false)}>
        <p>This browser cannot use Face ID or a screen lock, so it can keep the ride only on this device. In Safari or Chrome you can save it for good.</p>
        <div className="keep-acts wide">
          <button type="button" className="btn main" onClick={() => onClose(false)}>
            Back to the ride
          </button>
        </div>
      </Dialog>
    );

  return (
    <Dialog title="Keep this ride?" onClose={() => onClose(false)} locked={busy !== null}>
      <p>Save your progress with Face ID or your screen lock. Then your rides and your words stay, even if this browser forgets you. No email, no password.</p>
      <Note wrong={wrong}>{busy ? "Your device asks you now. Use Face ID, your finger or your screen lock." : null}</Note>
      <div className="keep-acts wide">
        <button type="button" className="btn main" aria-disabled={busy !== null} onClick={() => go(signInFirst ? "signIn" : "save")}>
          {signInFirst ? "Sign in" : "Save my progress"}
        </button>
        <button type="button" className="btn" disabled={busy !== null} onClick={() => onClose(false)}>
          Not now
        </button>
      </div>
      {!signInFirst && (
        <button type="button" className="link keep-other" disabled={busy !== null} onClick={() => go("signIn")}>
          I have saved rides already. Sign in
        </button>
      )}
    </Dialog>
  );
}
