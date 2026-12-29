import { Suspense, use, useEffect, useRef, useState, type ReactNode } from "react";
import type { Line, Receipt, SceneInfo } from "../contract";
import { offersSave, saveAnswered, SaveOffer } from "../game/account";
import { hasAnsweredCall } from "../game/first";
import { useGame } from "../game/live";
import { useSong } from "../game/song";
import { freshOffer, LONG_LINE, nextBack, notSure, spokenLines, understoodLines, type Spoken, type State } from "../game/store";
import { wasRude } from "../game/tone";
import { htmlLang, t } from "../i18n";
import { openPage } from "../pages";
import { tongueOf } from "../phone/tongues";
import { Village } from "../parts/Village";
import { Icon } from "../parts/Icon";
import { RideMade } from "../parts/Made";
import { TellLink } from "../parts/Tell";
import { WatchContext } from "../watch/context";
import { CheckClip, PickLine, WatchDock } from "../watch/WatchParts";
import { PickMeter, useNamed, YourPick, type Pick } from "../watch/YourPick";
import { Manners, Unsure } from "./Manners";
import { NewSentence } from "./NewSentence";
import { OnceCard, SlipCard } from "./SlipCard";
import { paintCard, shareCard } from "./share";
import { SongWords } from "./SongWords";
import { anyBack, WonBack } from "./WonBack";

/** The end of the ride: a receipt when the price is agreed, a kind word when it is not. */
export function End() {
  const { game, state } = useGame();
  const { turn, scene } = state;
  if (!turn || !scene) return null;
  const { receipt } = turn;
  if (state.fresh?.open) return <NewSentence fresh={state.fresh} />;
  if (turn.stage === "won" && receipt) return <Won receipt={receipt} scene={scene} />;
  return (
    <>
      <Top />
      <Lost scene={scene} again={game.board} />
    </>
  );
}

/** A word that is still open comes back in the next ride, so the link says which one. */
const rideAgain = (state: State, plain: "won.again" | "lost.again") => {
  const word = nextBack(state);
  return word ? t("won.winBack", { word }) : t(plain);
};

const Top = ({ children }: { children?: ReactNode }) => (
  <header className="top on-street">
    <button type="button" className="round" aria-label={t("street.leave")} onClick={() => history.back()}>
      <Icon name="close" />
    </button>
    {children}
  </header>
);

function Won({ receipt, scene }: { receipt: Receipt; scene: SceneInfo }) {
  const { game, state } = useGame();
  const { slips, cleared, turn } = state;
  const watch = use(WatchContext);
  const watching = watch !== null;
  const [pick, setPick] = useState<Pick | null>(null);
  const answer = useNamed(pick)?.npc ?? (pick === "wrong" && watch?.slip.answer);
  const [card, setCard] = useState<Blob | null>(null);
  const [saved, setSaved] = useState(false);
  const { firstQuote } = state;
  const kept = firstQuote - receipt.paid;
  const offer = freshOffer(state) !== null;
  const callFirst = !!tongueOf(scene.lang) && !hasAnsweredCall();
  // The card of a word that is right now has the count as its title.
  const won = !watching && anyBack(state) && !(slips.length ? slips.every((w) => w.fixed) : cleared.length);
  // One big button at a time. The village of `Village` is for a ride that had no new sentence to offer.
  const listens = !offer && !state.fresh && scene.lang === "kn-IN";

  // The last thing on the receipt, as a quiet link. It covers nothing, and it waits for as long as the player likes.
  const [saving, setSaving] = useState(false);
  const [keep, setKeep] = useState(false);
  const head = useRef<HTMLHeadingElement>(null);
  const chose = useRef(false);
  useEffect(() => {
    // Back from the choice: the bill can take the focus only when it is on the screen again.
    if (chose.current && !pick) head.current?.focus({ preventScroll: true });
    chose.current = pick !== null;
  }, [pick]);
  useEffect(() => {
    // Nothing of a ride with a computer voice is kept, so there is nothing to save.
    if (watching || state.computer) return;
    let gone = false;
    void offersSave().then((yes) => !gone && setSaving(yes));
    return () => {
      gone = true;
    };
  }, [watching, state.computer]);

  // Painted before the tap: iOS opens the share sheet only right after a touch.
  useEffect(() => {
    if (watching) return;
    void paintCard(state.computer ? { ...receipt, fixed: [] } : receipt, scene, firstQuote).then(setCard, () => setCard(null));
  }, [receipt, scene, firstQuote, watching, state.computer]);

  // The film of his song, when this phone made one. Without it the picture is shared.
  const { song, film } = useSong();
  const gift = film === "wait" ? null : film ?? card;
  const sung = useRef(false);
  useEffect(() => {
    if (sung.current && !song) head.current?.focus({ preventScroll: true });
    sung.current = song !== null;
  }, [song]);
  const share = (look: string) => (
    <button type="button" className={look} disabled={!gift} onClick={() => gift && void shareCard(gift).then((how) => setSaved(how === "saved"))}>
      <Icon name="share" size={20} />
      {t(film ? (saved ? "won.savedFilm" : "won.shareFilm") : saved ? "won.saved" : "won.share")}
    </button>
  );
  if (song) return <SongWords song={song} scene={scene} paid={receipt.paid} was={firstQuote} />;

  // A film of this ride is there only now, so sharing it takes the first place, and what stood there moves to the list below.
  // The button keeps that place while the film gets ready, so that nothing moves under a finger.
  const filmed = film !== null;
  const next = (secondary = false) => filmed ? share(secondary ? "btn" : "btn main wide")
    : offer ? <Offer secondary={secondary} />
    : listens ? <Village main={!secondary} onOpen={game.speaker.stop} />
    : share(secondary ? "link" : "btn main wide");

  return (
    <>
      <Top>{pick && <PickMeter pick={pick} who={scene.npc.name} />}</Top>
      {answer && <Again key={answer.meaning} line={answer} lang={htmlLang(scene.lang)} />}
      <section className="sheet won">
        <div className="sheet-body" inert={pick !== null}>
          <h1 ref={head} tabIndex={-1} className="small">{watching ? "Recorded ride to Majestic" : t(kept > 0 ? "won.better" : "won.there")}</h1>
          <div className="receipt">
            <dl>
              <div className="total">
                <dt>{kept > 0 ? <span className="kept">{t("won.saving", { amount: kept })}</span> : t("won.paid")}</dt>
                <dd>
                  {kept > 0 && <s><span className="sr">{t("won.quote")} </span>₹{firstQuote}</s>}
                  {kept > 0 && <span className="sr">{t("won.paid")} </span>}₹{receipt.paid}
                </dd>
              </div>
            </dl>
            {turn?.day && <p className="receipt-cue">{t(`day.${turn.day}Result`)}</p>}
            <PickLine />
            {state.computer && <p className="receipt-cue">{t("file.notCounted")}</p>}
            {won ? <WonBack /> : (state.best || watching) && !state.computer && !state.slipLost && !slips.length && !cleared.length && !notSure(state).length && <p className="receipt-cue">{t("won.noSlips")}</p>}
          </div>
          {!watching && !state.computer && (state.best
            ? <Best line={state.best} scene={scene} />
            : understoodLines(state).length > 0 && <Understood scene={scene} />)}
          <SlipCard watching={watching} />
          {watching && <Unsure />}
          <Manners />
          <OnceCard />
          {watching && <CheckClip />}
          {watching ? <RideMade /> : (
            <More>
              <Unsure />
              {filmed ? offer ? <Offer secondary /> : listens && <Village main={false} onOpen={game.speaker.stop} />
                : (offer || listens) && share("link")}
              {state.sounds.length > 0 && <SoundsLink />}
              <button type="button" className="link" onClick={() => history.back()}>
                {t("won.other")}
              </button>
            </More>
          )}
          {saving && SaveOffer && (keep ? (
            <Suspense>
              <InView />
              <SaveOffer
                onSaved={saveAnswered}
                onClose={() => {
                  saveAnswered();
                  setSaving(false);
                  head.current?.focus({ preventScroll: true });
                }}
              />
            </Suspense>
          ) : (
            <button type="button" className="link keep-ride" onClick={() => setKeep(true)}>{t("save.title")}</button>
          ))}
        </div>
        {watch ? (
          pick ? (
            <YourPick
              who={scene.npc.name}
              word={(cleared.at(-1) ?? slips.at(-1))?.word}
              pick={pick}
              back={t("watch.toBill")}
              onPick={setPick}
              onClose={() => {
                watch.leave();
                setPick(null);
              }}
            />
          ) : (
            <WatchDock onTry={() => { watch.meet(); setPick("open"); }} />
          )
        ) : (
          <div className="dock stack">
            {callFirst ? <CallLink lang={scene.lang} main /> : next()}
            <div className="pair">
              {callFirst && next(true)}
              <button type="button" className="link" onClick={game.board}>
                {rideAgain(state, "won.again")}
              </button>
              {!callFirst && <CallLink lang={scene.lang} />}
            </div>
          </div>
        )}
      </section>
    </>
  );
}

/** The line he understood that brought the price down most, or the longest clear line. */
function Best({ line, scene }: { line: Line; scene: SceneInfo }) {
  const { game, state } = useGame();
  const src = state.bestVoice ?? line.audio ?? line.slow, on = state.playing === "best";
  return (
    <div className="best">
      {understoodLines(state).length ? <Understood scene={scene} /> : <h2>{t("won.best", { who: scene.npc.name })}</h2>}
      <p>
        <b>{line.roman}</b>
        <span lang={htmlLang(scene.lang)}>{line.text}</span>
        {state.ui !== scene.lang && <span>{line.meaning}</span>}
      </p>
      {src && (
        <button type="button" className="round" aria-label={`${t("street.hearIt")}: ${line.roman}`} aria-pressed={on} disabled={state.mic !== "off"} onClick={() => void game.playBest()}>
          <Icon name={on ? "stop" : "sound"} />
        </button>
      )}
    </div>
  );
}

/** Every line of this ride. The list uses the street's examples. The player's best take stays on the receipt. */
function Understood({ scene }: { scene: SceneInfo }) {
  const { game, state } = useGame();
  const dialog = useRef<HTMLDialogElement>(null);
  const [failed, setFailed] = useState(false);
  const lines = spokenLines(state), of = lines.length, n = lines.filter((l) => l.understood).length;
  const who = scene.npc.name;
  // A low count is no title for somebody who just got the price. The list itself says what he understood, line by line.
  const title = n * 2 < of ? t("sign.more", { n: of }) : t(n < of ? "won.linesOf" : n === 1 ? "won.line" : "won.lines", { n, of, who });
  return (
    <>
      <button type="button" className="understood" aria-haspopup="dialog" onClick={() => {
        game.speaker.stop();
        setFailed(false);
        dialog.current?.showModal();
      }}>
        {title}<Icon name="down" size={16} />
      </button>
      <dialog ref={dialog} className="village heard-lines" aria-label={title} onClose={game.speaker.stop}>
        <div className="listen-top">
          {title}
          <button type="button" className="link" aria-label={t("tell.close")} onClick={() => dialog.current?.close()}>
            <Icon name="close" />
          </button>
        </div>
        {failed && <p role="alert">{t("listen.failed")}</p>}
        {lines.map((said, index) => {
          const { line, understood } = said, why = !understood && whyNot(said, who);
          const on = state.playing === `understood ${index}`;
          const words = <span><b>{line.roman}</b><span lang={htmlLang(scene.lang)}>{line.text}</span>{state.ui !== scene.lang && line.meaning}{why && <span className="heard-as">{why}</span>}</span>;
          // The player's own words: nobody recorded them, so there is nothing to play.
          if (!line.audio && !line.slow) return <p key={index} className="heard-line">{words}</p>;
          return (
            <button type="button" key={index} className="heard-line" data-missed={!understood || undefined} aria-pressed={on} onClick={async () => {
              setFailed(false);
              const result = await game.playUnderstood(index);
              if (result === "failed" || result === "blocked") setFailed(true);
            }}>
              {words}
              <Icon name={on ? "stop" : "sound"} />
            </button>
          );
        })}
        <p className="note">{t("lines.device")}</p>
      </dialog>
    </>
  );
}

/** One quiet line under a line that he did not understand. A word that was not clear is about our ear, and it is not called wrong. */
const whyNot = ({ heard, unclear }: Spoken, who: string) =>
  unclear ? t("ear.notHeard", { word: unclear.join(", ") })
    : heard === undefined ? null
    : heard ? `${t("call.heard", { who })}: ${heard}` : t("strip.gone");

/** What the driver answers to the pick of the viewer: the same words as in the ride. */
const Again = ({ line, lang }: { line: Line; lang: string }) => (
  <div className="caption on-street" aria-live="polite">
    <div className="caption-box" data-long={line.text.length > LONG_LINE || undefined}>
      <span className="caption-line" lang={lang}>{line.text}</span>
      <span className="caption-means">{line.meaning}</span>
    </div>
  </div>
);

/** What comes after a tap at the end of the sheet is brought into view. */
function InView() {
  const here = useRef<HTMLSpanElement>(null);
  useEffect(() => here.current?.nextElementSibling?.scrollIntoView({ block: "nearest" }), []);
  return <span ref={here} hidden />;
}

/** What nobody needs to go on: one quiet line that opens. */
const More = ({ children }: { children: ReactNode }) => (
  <details className="why end-more">
    <summary>{t("start.more")}</summary>
    <div className="stack">
      {children}
      <TellLink />
      <RideMade />
    </div>
  </details>
);

const SoundsLink = () => (
  <button type="button" className="link" onClick={() => openPage("sounds")}>
    {t("won.sounds")}
  </button>
);

/** Somewhere new to go: the live phone call, where Manju speaks the language of this ride. */
const CallLink = ({ lang, main = false }: { lang: string; main?: boolean }) => tongueOf(lang) && (
  <button type="button" className={main ? "btn main wide" : "btn"} onClick={() => openPage("manju", lang)}>
    <Icon name="phone" size={20} />
    {t("won.manju")}
  </button>
);

/** The word that slipped, in a sentence that was not in the ride. */
function Offer({ secondary = false }: { secondary?: boolean }) {
  const { game, state } = useGame();
  const slip = freshOffer(state);
  if (!slip) return null;
  return (
    <button type="button" className={secondary ? "link" : "btn main wide"} disabled={state.mic !== "off"} onClick={game.openFresh}>
      {t(slip.open ? "fresh.again" : "fresh.offer", { word: slip.word.meantRoman })}
    </button>
  );
}

function Lost({ scene, again }: { scene: SceneInfo; again: () => void }) {
  const { state } = useGame();
  const rude = wasRude(state.turn);
  const callFirst = !!tongueOf(scene.lang) && !hasAnsweredCall();
  return (
    <section className="sheet lost">
      <div className="sheet-body">
        <h1 className="small">{t("lost.title", { who: scene.npc.name })}</h1>
        <p className="lead">{t(rude ? "lost.rude" : "lost.body")}</p>
        {state.computer && <p className="note">{t("file.notCounted")}</p>}
        <Manners />
        <SlipCard />
        <OnceCard />
        <More><Unsure /><SoundsLink /></More>
      </div>
      <div className="dock stack">
        {callFirst && <CallLink lang={scene.lang} main />}
        <Offer secondary={callFirst} />
        <button type="button" className={callFirst || freshOffer(state) ? "link" : "btn main wide"} onClick={again}>
          {rideAgain(state, "lost.again")}
        </button>
        {!callFirst && <CallLink lang={scene.lang} />}
      </div>
    </section>
  );
}
