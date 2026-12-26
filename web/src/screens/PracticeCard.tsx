import { use, useEffect, useState } from "react";
import { account, type SlipWord } from "../account/api";
import { useGame } from "../game/live";
import { rich, t } from "../i18n";
import { Icon } from "../parts/Icon";
import { TomorrowContext } from "../watch/context";

/** The word of the day, or the one of the demo. */
export function PracticeCard() {
  const demo = use(TomorrowContext);
  if (!demo) return <DuePractice />;
  return (
    <>
      <p className="lead before-card">In another ride, a learner clearly missed one word and tried it again. The next day, the word waits here.</p>
      <Card word={demo} />
    </>
  );
}

/** The server chooses one word and tells us when to ask again, even if the tab stays open overnight. */
function DuePractice() {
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
  return <Card word={word} saving={saving} failed={failed} onLater={() => void later()} />;
}

/** `onLater` is not there in the demo: nothing is saved, so nothing can wait. */
function Card({ word, saving = false, failed = false, onLater }: { word: SlipWord; saving?: boolean; failed?: boolean; onLater?: () => void }) {
  const { game, state } = useGame();
  const name = (roman: string | undefined, text: string, meaning?: string) => (
    <strong>{roman ?? text}{meaning && meaning !== text ? ` (${meaning})` : ""}</strong>
  );
  return (
    <div className="practice-card">
      <button type="button" aria-busy={state.mic === "sending"} disabled={saving || state.mic !== "off"} onClick={() => void game.practise(word)}>
        <span><span className="sr">{t("practice.action")}. </span>{word.meantMeaning && word.meantMeaning !== word.meant ? rich("fresh.recall", { meaning: <strong>{word.meantMeaning}</strong> }) :
          rich("practice.today", { heard: name(word.heardRoman, word.heard, word.heardMeaning), meant: name(word.meantRoman, word.meant, word.meantMeaning) })}</span>
        <Icon name="on" size={20} />
      </button>
      {onLater && <button type="button" className="link" aria-busy={saving} disabled={saving || state.mic !== "off"} onClick={onLater}>{t("practice.later")}</button>}
      {failed && <p role="alert">{t("trouble.server.body")}</p>}
    </div>
  );
}
