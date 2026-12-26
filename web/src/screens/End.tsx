import { Suspense, use, useEffect, useState } from "react";
import type { Receipt, SceneInfo } from "../contract";
import { SaveSheet, shouldAsk } from "../game/account";
import { useGame } from "../game/live";
import { freshOffer, notSure } from "../game/store";
import { wasRude } from "../game/tone";
import { htmlLang, t } from "../i18n";
import { openPage } from "../pages";
import { Village } from "../parts/Village";
import { Icon } from "../parts/Icon";
import { RideMade } from "../parts/Made";
import { TellLink } from "../parts/Tell";
import { WatchContext } from "../watch/context";
import { CheckClip, WatchDock } from "../watch/WatchParts";
import { Manners, Unsure } from "./Manners";
import { NewSentence } from "./NewSentence";
import { OnceCard, SlipCard } from "./SlipCard";
import { paintCard, shareCard } from "./share";

/** The end of the ride: a receipt when the price is agreed, a kind word when it is not. */
export function End() {
  const { game, state } = useGame();
  const { turn, scene } = state;
  if (!turn || !scene) return null;
  const { receipt } = turn;
  if (state.fresh?.open) return <NewSentence fresh={state.fresh} />;
  return (
    <>
      <header className="top on-street">
        <button type="button" className="round" aria-label={t("street.leave")} onClick={() => history.back()}>
          <Icon name="close" />
        </button>
      </header>
      {turn.stage === "won" && receipt ? <Won receipt={receipt} scene={scene} /> : <Lost scene={scene} again={game.board} />}
    </>
  );
}

function Won({ receipt, scene }: { receipt: Receipt; scene: SceneInfo }) {
  const { game, state } = useGame();
  const { slips, cleared, turn } = state;
  const watching = use(WatchContext) !== null;
  const [card, setCard] = useState<Blob | null>(null);
  const [saved, setSaved] = useState(false);
  const { firstQuote } = state;
  const kept = firstQuote - receipt.paid;
  const offer = freshOffer(state) !== null;
  // One big button at a time. The village of `Village` is for a ride that had no new sentence to offer.
  const listens = !offer && !state.fresh && scene.lang === "kn-IN";
  const [listening, setListening] = useState(false);

  // The win comes first. Then the question, once.
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (watching) return;
    let gone = false;
    const timer = setTimeout(() => void shouldAsk().then((yes) => !gone && setSaving(yes)), 9000);
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [watching]);

  // Painted before the tap: iOS opens the share sheet only right after a touch.
  useEffect(() => {
    if (watching) return;
    void paintCard(receipt, scene, firstQuote).then(setCard, () => setCard(null));
  }, [receipt, scene, firstQuote, watching]);

  return (
    <>
      <section className="sheet won">
        <div className="sheet-body">
          <h1 className="small">{watching ? "Recorded ride to Majestic" : t(kept > 0 ? "won.better" : "won.there")}</h1>
          <div className="receipt">
            {!watching && <p className="receipt-place">{scene.title}</p>}
            <dl>
              {firstQuote > 0 && (
                <div>
                  <dt>{t("won.quote")}</dt>
                  <dd>₹{firstQuote}</dd>
                </div>
              )}
              <div className="total">
                <dt>{t("won.paid")}</dt>
                <dd>₹{receipt.paid}</dd>
              </div>
              {kept > 0 && (
                <div className="kept">
                  <dt>{t("won.kept")}</dt>
                  <dd>₹{kept}</dd>
                </div>
              )}
            </dl>
            {!slips.length && !cleared.length && !notSure(state).length && <p className="receipt-cue">{t("won.noSlips")}</p>}
          </div>
          <SlipCard watching={watching} />
          <Manners />
          <OnceCard />
          {watching && <CheckClip />}
          <Unsure />
          <RideMade />
          {!watching && <TellLink />}
        </div>
        {watching ? (
          <WatchDock />
        ) : (
          <div className="dock stack">
            <Offer />
            {listens && <Village onOpen={() => { game.speaker.stop(); setListening(true); }} onClose={() => setListening(false)} />}
            <button
              type="button"
              className={offer || listens ? "link" : "btn main wide"}
              disabled={!card}
              onClick={() => card && void shareCard(card).then((how) => setSaved(how === "saved"))}
            >
              <Icon name="share" size={20} />
              {t(saved ? "won.saved" : "won.share")}
            </button>
            <div className="pair">
              <button type="button" className="link" onClick={game.board}>
                {t("won.again")}
              </button>
              <button type="button" className="link" onClick={() => openPage("sounds")}>
                {t("won.sounds")}
              </button>
            </div>
          </div>
        )}
      </section>
      {saving && !listening && SaveSheet && (
        <Suspense>
          <SaveSheet onClose={() => setSaving(false)} />
        </Suspense>
      )}
    </>
  );
}

/** The word that slipped, in a sentence that was not in the ride. */
function Offer() {
  const { game, state } = useGame();
  const slip = freshOffer(state);
  if (!slip) return null;
  return (
    <button type="button" className="btn main wide" disabled={state.mic !== "off"} onClick={game.openFresh}>
      {t("fresh.offer", { word: slip.word.meantRoman })}
    </button>
  );
}

function Lost({ scene, again }: { scene: SceneInfo; again: () => void }) {
  const { state } = useGame();
  const rude = wasRude(state.turn);
  return (
    <section className="sheet lost">
      <div className="sheet-body">
        <h1 className="small">{t("lost.title", { who: scene.npc.name })}</h1>
        <p className="lead">{t(rude ? "lost.rude" : "lost.body")}</p>
        <Manners />
        <SlipCard />
        <OnceCard />
        <Unsure />
        <RideMade />
        <TellLink />
      </div>
      <div className="dock stack">
        <Offer />
        <button type="button" className={freshOffer(state) ? "btn wide" : "btn main wide"} onClick={again}>
          {t("lost.again")}
        </button>
        <button type="button" className="link" onClick={() => openPage("sounds")}>
          {t("won.sounds")}
        </button>
      </div>
    </section>
  );
}
