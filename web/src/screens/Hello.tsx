import { useEffect, useState } from "react";
import type { Lang } from "../contract";
import { useGame } from "../game/live";
import { htmlLang, t } from "../i18n";
import { CapitalHint } from "../parts/CapitalHint";
import { Icon } from "../parts/Icon";
import { TalkButton } from "../parts/TalkButton";
import { TroubleCard } from "../parts/TroubleCard";

/** The first word on any street. */
const HELLO: Record<Lang, [text: string, roman: string]> = {
  "kn-IN": ["ನಮಸ್ಕಾರ", "namaskaara"],
  "hi-IN": ["नमस्ते", "namaste"],
  "ta-IN": ["வணக்கம்", "vaNakkam"],
  "te-IN": ["నమస్కారం", "namaskaaram"],
  "ml-IN": ["നമസ്കാരം", "namaskaaram"],
  "mr-IN": ["नमस्कार", "namaskaar"],
  "bn-IN": ["নমস্কার", "nomoshkar"],
  "gu-IN": ["નમસ્તે", "namaste"],
  "pa-IN": ["ਸਤ ਸ੍ਰੀ ਅਕਾਲ", "sat sri akaal"],
  "od-IN": ["ନମସ୍କାର", "namaskaara"],
  "en-IN": ["Hello", "hello"],
};

/** The microphone check. It is also the first word the player says out loud. */
export function Hello() {
  const { game, state } = useGame();
  const { mic, hello, trouble, scene } = state;
  const lang = scene?.lang ?? "kn-IN";
  const [text, roman] = HELLO[lang];
  const heard = hello === "heard" && mic === "off";
  // The browser asks for the microphone, and the question can be easy to miss on a large screen.
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    setAsking(false);
    if (mic !== "opening") return;
    const timer = setTimeout(() => setAsking(true), 900);
    return () => clearTimeout(timer);
  }, [mic]);
  return (
    <>
      <header className="top on-street">
        <button type="button" className="round" aria-label={t("back")} onClick={() => history.back()}>
          <Icon name="back" />
        </button>
      </header>
      <section className="sheet hello">
        {trouble ? (
          <div className="sheet-body">
            <TroubleCard trouble={trouble} />
          </div>
        ) : (
          <>
            <div className="sheet-body centre">
              <h1 className="small">{t(heard ? "hello.heard" : "hello.title")}</h1>
              <p className="big-word" data-heard={heard || undefined}>
                <b>{roman}</b>
                <span lang={htmlLang(lang)}>{text}</span>
              </p>
              <CapitalHint text={roman} />
              <p className="note" role="status">
                {heard ? t("hello.next") : asking ? t("hello.allow") : hello === "quiet" && mic === "off" ? t("hello.quiet") : null}
              </p>
              {!heard && (
                <details className="why">
                  <summary>{t("hello.privacy")}</summary>
                  <p>{t("hello.why")} {t("hello.notice")}</p>
                  <a className="link" href="/privacy/" target="_blank" rel="noreferrer">{t("hello.policy")} <Icon name="on" size={18} /></a>
                </details>
              )}
            </div>
            <div className="dock centre">
              {heard ? (
                <p className="heard">
                  <span>
                    <Icon name="check" size={34} />
                  </span>
                  {t("hello.coming", { who: scene?.npc.name ?? "" })}
                </p>
              ) : (
                <TalkButton mic={mic} onTap={game.talk} max={5000} label={t("hello.tap")} />
              )}
            </div>
          </>
        )}
      </section>
    </>
  );
}
