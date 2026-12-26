import "../account/keep.css";
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { Dialog } from "../account/Dialog";
import { useGame } from "../game/live";
import { rich, t } from "../i18n";
import { askForKey, closeKeySheet, dropOwnKey, hasOwnKey, keySheet, tryKey, watchKey, type KeyTrouble, type Why } from "../own-key";

export const useOwnKey = () => useSyncExternalStore(watchKey, hasOwnKey);

/** Who pays now, and the way to change it. */
export function KeyLink({ className = "link" }: { className?: string }) {
  const own = useOwnKey();
  return (
    <button type="button" className={className} aria-haspopup="dialog" onClick={() => askForKey()}>
      {t(own ? "key.on" : "key.offer")}
    </button>
  );
}

/** When the payer changes, the thing that was refused can go on. */
export function useNewPayer(then: () => void) {
  const own = useOwnKey();
  const was = useRef(own);
  const run = useRef(then);
  run.current = then;
  useEffect(() => {
    if (was.current === own) return;
    was.current = own;
    run.current();
  }, [own]);
}

/** The visitor's own key, or the key of this site. */
export function KeySheet() {
  const open = useSyncExternalStore(watchKey, keySheet);
  // The words of the sheet follow the language of the page.
  useGame();
  return open && <Sheet why={open.why} />;
}

function Sheet({ why }: { why: Why }) {
  const own = useOwnKey();
  const closed = why === "closed";
  const [key, setKey] = useState("");
  const [remember, setRemember] = useState(false);
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState<KeyTrouble | "busy" | "empty" | null>(why === "closed" ? null : why);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    // People copy a key with a space or a new line at its end.
    const clean = key.trim();
    if (!clean) return setWrong("empty");
    if (!/^[!-~]{16,200}$/.test(clean)) return setWrong("sarvam_key");
    setBusy(true);
    setWrong(null);
    const no = await tryKey(clean, remember);
    setBusy(false);
    if (no) setWrong(no);
    else closeKeySheet();
  };

  return (
    <Dialog title={t("key.title")} onClose={closeKeySheet} locked={busy}>
      <p>{t(own ? "key.now" : closed ? "key.closed" : "key.why")}</p>
      <form className="own-key" onSubmit={save}>
        <label>
          <b>{t("key.field")}</b>
          <input
            type="password"
            name="sarvam-key"
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="done"
            value={key}
            aria-invalid={wrong !== null && wrong !== "busy"}
            aria-describedby="own-key-note"
            onChange={(e) => (setKey(e.target.value), setWrong(null))}
          />
        </label>
        <p id="own-key-note" className="keep-note" data-tone={wrong ? "bad" : undefined} aria-live="polite">
          {wrong
            ? t(`key.wrong.${wrong}`)
            : rich("key.where", {
                site: (
                  <a href="https://dashboard.sarvam.ai/" target="_blank" rel="noreferrer">
                    dashboard.sarvam.ai
                  </a>
                ),
              })}
        </p>
        <label className="own-key-stay">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
          <span>{t("key.remember")}</span>
        </label>
        <div className="keep-acts wide">
          <button type="submit" className="btn main" aria-disabled={busy}>
            {t(busy ? "key.checking" : "key.use")}
          </button>
          <button type="button" className="btn" disabled={busy} onClick={() => (closed || dropOwnKey(), closeKeySheet())}>
            {t(closed ? "street.cancel" : "key.site")}
          </button>
        </div>
        <p className="keep-small">{t("key.safe")}</p>
      </form>
    </Dialog>
  );
}
