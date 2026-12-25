import { useEffect, useState } from "react";
import { account, type Me } from "./api";
import { Dialog } from "./Dialog";
import { Note } from "./Note";
import { canSave, useTask } from "./use";
import { t } from "../i18n";
import "./keep.css";

const WHY = ["cancelled", "already", "offline", "expired"] as const;
const isWhy = (r: string): r is (typeof WHY)[number] => (WHY as readonly string[]).includes(r);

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
  const says = wrong && { ...wrong, text: isWhy(wrong.reason) ? t(`save.why.${wrong.reason}`) : wrong.text };

  if (saved)
    return (
      <Dialog title={t(here ? "save.here" : saved.merged ? "save.back" : "save.done")} onClose={() => onClose(true)}>
        <p>
          {saved.merged && `${t("save.merged")} `}
          {t("save.waits")}
        </p>
        {saved.passkeys.every((p) => !p.synced) && (
          <p className="keep-small">{t("save.oneDevice")}</p>
        )}
        <div className="keep-acts wide">
          <button type="button" className="btn main" onClick={() => onClose(true)}>
            {t("save.toRide")}
          </button>
          <a className="btn" href="/account/">
            {t("save.open")}
          </a>
        </div>
      </Dialog>
    );

  if (!canSave())
    return (
      <Dialog title={t("save.noLock")} onClose={() => onClose(false)}>
        <p>{t("save.noLockBody")}</p>
        <div className="keep-acts wide">
          <button type="button" className="btn main" onClick={() => onClose(false)}>
            {t("save.toRide")}
          </button>
        </div>
      </Dialog>
    );

  return (
    <Dialog title={t("save.title")} onClose={() => onClose(false)} locked={busy !== null}>
      <p>{t("save.body")}</p>
      <Note wrong={says}>{busy ? t("save.asks") : null}</Note>
      <div className="keep-acts wide">
        <button type="button" className="btn main" aria-disabled={busy !== null} onClick={() => go(signInFirst ? "signIn" : "save")}>
          {t(signInFirst ? "save.signIn" : "save.go")}
        </button>
        <button type="button" className="btn" disabled={busy !== null} onClick={() => onClose(false)}>
          {t("save.later")}
        </button>
      </div>
      {!signInFirst && (
        <button type="button" className="link keep-other" disabled={busy !== null} onClick={() => go("signIn")}>
          {t("save.have")}
        </button>
      )}
    </Dialog>
  );
}
