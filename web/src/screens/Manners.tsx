import type { Phrase } from "../contract";
import { canMishear } from "../ear/doubt";
import { useGame } from "../game/live";
import { notSure } from "../game/store";
import { lessons } from "../game/tone";
import { htmlLang, rich, t } from "../i18n";

/** The end of a ride with a rude word in it: the word of respect that was missing. */
export function Manners() {
  const { state } = useGame();
  const { turn, scene } = state;
  const list = lessons(turn?.manners);
  if (!list.length || !scene) return null;
  const lang = htmlLang(scene.lang);
  const row = (label: string, { text, roman, meaning }: Phrase, tone: "wrong" | "right") => (
    <div data-tone={tone}>
      <dt>{label}</dt>
      <dd>
        <b>{roman}</b> <span lang={lang}>{text}</span>
        <small>{meaning}</small>
      </dd>
    </div>
  );
  return (
    <div className="end-card manners">
      <h2 className="cue">{t("manners.title")}</h2>
      {list.map((m) => (
        <div key={`${m.said?.text}${m.say.text}`}>
          {!m.said && <p>{t("manners.rude")}</p>}
          <dl>
            {m.said && row(t(canMishear(scene) ? "proof.street" : "ear.playYours"), m.said, "wrong")}
            {row(t("manners.say", { who: scene.npc.name }), m.say, "right")}
          </dl>
        </div>
      ))}
    </div>
  );
}

/** Words that the ear could not tell. They passed, and the player is told so. */
export function Unsure() {
  const { state } = useGame();
  const all = notSure(state);
  // The word that was closed on the card of this screen has its line there.
  const open = state.again === "open" ? all.filter((w) => w.word !== state.unsure.at(-1)?.word) : all;
  if (!open.length) return null;
  const words = open.slice(-3).map((w) => w.roman).join(", ");
  return <p className="note not-sure">{rich("ear.notHeard", { word: <b>{words}</b> })}</p>;
}
