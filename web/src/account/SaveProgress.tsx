import { useEffect, useRef, useState, type ReactNode } from "react";
import { account, type Me } from "./api";
import { Note } from "./Note";
import { canSave, useTask } from "./use";
import { t } from "../i18n";
import "./keep.css";

const WHY = ["cancelled", "already", "offline", "expired"] as const;
const isWhy = (r: string): r is (typeof WHY)[number] => (WHY as readonly string[]).includes(r);

type Account = Extract<Me, { who: "account" }>;

/** After a good ride, on the receipt: "Keep this ride?" It covers nothing and waits. One tap, then the phone asks for the
 *  face or the finger. */
export default function SaveProgress({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const { busy, wrong, run } = useTask();
  const [saved, setSaved] = useState<Account | null>(null);
  const [here, setHere] = useState(false);

  // Saved or signed in on another tab while this offer waited: say so, and do not ask again.
  useEffect(() => {
    if (saved) return;
    const look = () => {
      if (document.hidden || busy) return;
      account.me().then(
        (me) => {
          if (me.who !== "account") return;
          setHere(true);
          setSaved(me);
          onSaved();
        },
        () => {}, // The button tells what is wrong when somebody uses it.
      );
    };
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, [saved, busy]);

  const go = (how: "save" | "signIn") =>
    run(how, how, async () => {
      setSaved(await account[how]());
      onSaved();
    });
  const signInFirst = wrong?.door === "signIn";
  const says = wrong && { ...wrong, text: isWhy(wrong.reason) ? t(`save.why.${wrong.reason}`) : wrong.text };

  if (saved)
    return (
      <Card title={t(here ? "save.here" : saved.merged ? "save.back" : "save.done")} answer={!here}>
        <p>
          {saved.merged && `${t("save.merged")} `}
          {t("save.waits")}
        </p>
        {saved.passkeys.every((p) => !p.synced) && <p className="keep-small">{t("save.oneDevice")}</p>}
        <a className="btn" href="/account/">
          {t("save.open")}
        </a>
      </Card>
    );

  if (!canSave())
    return (
      <Card title={t("save.noLock")}>
        <p>{t("save.noLockBody")}</p>
      </Card>
    );

  return (
    <Card title={t("save.title")}>
      <p>{t("save.body")}</p>
      <Note wrong={says}>{busy ? t("save.asks") : null}</Note>
      <button type="button" className="btn" aria-disabled={busy !== null} onClick={() => go(signInFirst ? "signIn" : "save")}>
        {t(signInFirst ? "save.signIn" : "save.go")}
      </button>
      <div className="keep-links">
        {!signInFirst && (
          <button type="button" className="link" disabled={busy !== null} onClick={() => go("signIn")}>
            {t("save.have")}
          </button>
        )}
        <button type="button" className="link" disabled={busy !== null} onClick={onClose}>
          {t("save.later")}
        </button>
      </div>
    </Card>
  );
}

/** `answer`: it says what became of a tap, so a screen reader goes to it. An offer never takes the focus. */
function Card({ title, answer = false, children }: { title: string; answer?: boolean; children: ReactNode }) {
  const head = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (answer) head.current?.focus();
  }, [answer]);
  return (
    <section className="slip-card keep-card" aria-labelledby="keep-card">
      <h2 id="keep-card" ref={head} tabIndex={-1}>
        {title}
      </h2>
      {children}
    </section>
  );
}
