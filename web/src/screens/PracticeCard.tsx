import { useEffect, useState } from "react";
import { account, type SlipWord } from "../account/api";
import { useGame } from "../game/live";
import { rich, t } from "../i18n";
import { Icon } from "../parts/Icon";

/** The server chooses one word and tells us when to ask again, even if the tab stays open overnight. */
export function PracticeCard() {
  const { game, state } = useGame();
  const [word, setWord] = useState<SlipWord>();
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let timer = 0;
    let request = 0;
    const check = async () => {
      const current = ++request;
      clearTimeout(timer);
      const next = await account.due().catch(() => null);
      if (current !== request) return;
      if (!next) return setWord(undefined);
      if (next.refreshAfter) timer = window.setTimeout(check, next.refreshAfter * 1000);
      const first = next.due[0];
      const open = first && (await game.net.open().catch(() => null))?.open;
      if (current === request) setWord(open ? first : undefined);
    };
    const resume = () => { if (!document.hidden) void check(); };
    void check();
    document.addEventListener("visibilitychange", resume);
    return () => {
      request++;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [game]);
  if (!word) return null;
  const later = async () => {
    setFailed(false);
    setSaving(true);
    try {
      await account.later();
      setWord(undefined);
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  };
  const name = (roman: string | undefined, text: string, meaning?: string) => (
    <strong>{roman ?? text}{meaning && meaning !== text ? ` (${meaning})` : ""}</strong>
  );
  return (
    <div className="practice-card">
      <button type="button" aria-busy={state.mic === "sending"} disabled={saving || state.mic !== "off"} onClick={() => void game.practise(word)}>
        <span><span className="sr">{t("practice.action")}. </span>{rich("practice.today", {
          heard: name(word.heardRoman, word.heard, word.heardMeaning),
          meant: name(word.meantRoman, word.meant, word.meantMeaning),
        })}</span>
        <Icon name="on" size={20} />
      </button>
      <button type="button" className="link" aria-busy={saving} disabled={saving || state.mic !== "off"} onClick={later}>{t("practice.later")}</button>
      {failed && <p role="alert">{t("trouble.server.body")}</p>}
    </div>
  );
}
