import { account, type Me } from "./api";
import { Note } from "./Note";
import { canSave, useTask } from "./use";

type Account = Extract<Me, { who: "account" }>;

const ASKING = "Your device asks you now. Use Face ID, your finger or your screen lock.";

/**
 * The two ways in: a new account, or the one that the person has already. No email, no password.
 * `first` is the yellow button.
 */
export function Door({ first, save, onIn }: { first: "save" | "signIn"; save: string; onIn: (me: Account, how: "save" | "signIn") => void }) {
  const { busy, wrong, run } = useTask();

  if (!canSave())
    return (
      <p className="keep-note" data-tone="bad">
        This browser cannot use Face ID or a screen lock. Open this page in Safari or Chrome on your phone or computer.
      </p>
    );

  const go = (how: "save" | "signIn") => run(how, how, async () => onIn(await account[how](), how));
  const swapped = wrong?.door ?? first;
  const button = (how: "save" | "signIn") => (
    <button key={how} type="button" className={swapped === how ? "btn main" : "btn"} aria-disabled={busy !== null} onClick={() => go(how)}>
      {how === "save" ? save : "Sign in"}
    </button>
  );
  return (
    <div className="keep-door">
      <div className="keep-acts">{swapped === "save" ? [button("save"), button("signIn")] : [button("signIn"), button("save")]}</div>
      <Note wrong={wrong}>{busy ? ASKING : null}</Note>
    </div>
  );
}
