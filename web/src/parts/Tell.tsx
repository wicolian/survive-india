import "../account/keep.css";
import { useRef, useState, type FormEvent } from "react";
import { account, type Note } from "../account/api";
import { Dialog } from "../account/Dialog";
import { useGame } from "../game/live";
import { languageName, t } from "../i18n";

const ABOUT = ["heard", "line", "broken", "other"] as const;

/** The way to tell us what felt wrong, without an account. */
export function TellLink({ className = "link" }: { className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        {t("tell.open")}
      </button>
      {open && <Tell onClose={() => setOpen(false)} />}
    </>
  );
}

export function Tell({ onClose }: { onClose: () => void }) {
  const { scene, ui } = useGame().state;
  const [about, setAbout] = useState<Note["about"] | null>(null);
  const [words, setWords] = useState("");
  const [speaks, setSpeaks] = useState(false);
  const [step, setStep] = useState<"write" | "empty" | "sending" | "fail" | "sent">("write");
  const more = useRef<HTMLTextAreaElement>(null);

  if (step === "sent")
    return (
      <Dialog title={t("tell.thanks")} onClose={onClose}>
        <div className="keep-acts wide">
          <button type="button" className="btn main" onClick={onClose}>
            {t("tell.close")}
          </button>
        </div>
      </Dialog>
    );

  const sending = step === "sending";
  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (sending) return;
    // Words alone are enough. "Something else" alone is not.
    if (!words.trim() && (!about || about === "other")) {
      setStep("empty");
      if (about) more.current?.focus();
      return;
    }
    setStep("sending");
    const sent = await account.note({ about: about ?? "other", scene: scene?.id, ui, speaks, words: words.trim() }).then(
      () => true,
      () => false,
    );
    setStep(sent ? "sent" : "fail");
  };

  return (
    <Dialog title={t("tell.title")} onClose={onClose} locked={sending}>
      <form className="own-key tell" onSubmit={send}>
        <fieldset aria-label={t("tell.title")}>
          {ABOUT.map((a) => (
            <label key={a}>
              <input type="radio" name="about" checked={about === a} onChange={() => (setAbout(a), setStep("write"))} />
              <span>{t(`tell.${a}`)}</span>
            </label>
          ))}
        </fieldset>
        <label>
          <b>{t("tell.more")}</b>
          <textarea ref={more} rows={3} maxLength={300} value={words} onChange={(e) => (setWords(e.target.value), setStep("write"))} />
        </label>
        {scene && (
          <label className="own-key-stay">
            <input type="checkbox" checked={speaks} onChange={(e) => setSpeaks(e.target.checked)} />
            <span>{t("tell.speak", { language: languageName(scene.lang, ui) })}</span>
          </label>
        )}
        <p className="keep-note" data-tone="bad" aria-live="polite">
          {step === "empty" ? t("tell.pick") : step === "fail" ? t("tell.fail") : ""}
        </p>
        <div className="keep-acts wide">
          <button type="submit" className="btn main" aria-disabled={sending}>
            {t(sending ? "tell.sending" : "tell.send")}
          </button>
          <button type="button" className="btn" disabled={sending} onClick={onClose}>
            {t("street.cancel")}
          </button>
        </div>
        <p className="keep-small">{t("tell.safe")}</p>
      </form>
    </Dialog>
  );
}
