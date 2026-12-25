import { useGame } from "../game/live";
import { t } from "../i18n";
import { Icon } from "../parts/Icon";
import { TalkButton } from "../parts/TalkButton";
import { TroubleCard } from "../parts/TroubleCard";
import { useState } from "react";

/** The question is asked once, yes and no have the same size, and "no" costs nothing. */
export function Lend() {
  const { game, state } = useGame();
  const { mic, trouble, sample, quiet, playing } = state;
  const [agreed, setAgreed] = useState(false);
  const body = () => {
    if (trouble) return <TroubleCard trouble={trouble} />;
    if (sample)
      return (
        <>
          <h1 className="small">{t("lend.done")}</h1>
          <p className="lead">{t("lend.doneBody")}</p>
        </>
      );
    if (agreed)
      return (
        <>
          <h1 className="small">{t("lend.read")}</h1>
          <p className="read-out">{t("lend.passage")}</p>
          {quiet && (
            <p className="note" role="status">
              {t("lend.short")}
            </p>
          )}
        </>
      );
    return (
      <>
        <h1 className="small">{t("lend.title")}</h1>
        <p className="lead">{t("lend.why")}</p>
        <ul className="ticks">
          {(["lend.use", "lend.where", "lend.keep"] as const).map((k) => (
            <li key={k}>
              <Icon name="check" size={18} />
              {t(k)}
            </li>
          ))}
        </ul>
      </>
    );
  };
  return (
    <>
      <header className="top on-street">
        <button type="button" className="round" aria-label={t("back")} onClick={() => history.back()}>
          <Icon name="back" />
        </button>
      </header>
      <section className="sheet lend">
        <div className="sheet-body">{body()}</div>
        {!trouble && (
          <div className="dock centre">
            {sample ? (
              <div className="stack">
                <button type="button" className="btn main wide" onClick={() => game.leaveVoice()}>
                  {t("lend.go")}
                </button>
                <button type="button" className="link" disabled={playing !== null} onClick={() => game.leaveVoice(false)}>
                  {t("lend.undo")}
                </button>
              </div>
            ) : agreed ? (
              <TalkButton mic={mic} onTap={game.talk} max={12_000} label={t("lend.tap")} />
            ) : (
              <div className="pair">
                <button type="button" className="btn" onClick={() => game.leaveVoice(false)}>
                  {t("lend.no")}
                </button>
                <button type="button" className="btn" onClick={() => setAgreed(true)}>
                  {t("lend.yes")}
                </button>
              </div>
            )}
          </div>
        )}
      </section>
    </>
  );
}
