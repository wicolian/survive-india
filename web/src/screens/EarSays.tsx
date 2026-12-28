import type { EarReport, TurnOut } from "../contract";
import { doubtful, firstOpen } from "../ear/doubt";
import type { useEar } from "../ear/useEar";
import { evidence } from "../ear/listens";
import { useGame } from "../game/live";
import { t } from "../i18n";
import { Icon } from "../parts/Icon";
import { HowHeard } from "../parts/HowHeard";
import { Why, wordChoice, WordLines } from "../parts/WordLines";

/** A word that was not heard well is never called right, and never a slip. */
export function notHeard({ words }: EarReport): string | null {
  const unsure = words.filter((w) => w.verdict === "unsure");
  if (!unsure.length) return null;
  if (unsure.length === words.length) return t("lab.unsure");
  return unsure.length === 1 ? t("ear.notHeard", { word: unsure[0]!.meantRoman }) : t("ear.notHeardSome");
}

/** He answered, so the line got through. Then a word that we are not sure of looks like the others: the doubt is about our ear. */
export const gotThrough = ({ words }: EarReport, { heard, mood, misheard }: Pick<TurnOut, "heard" | "mood" | "misheard">): boolean =>
  !!heard && !heard.wrong && !misheard && mood !== "confused" && firstOpen(words) < 0;

/** He understood the line, and it has a word that we are not sure of. Not when that word was another one with a clear meaning, as "more" for
 *  "less": the page says so. */
export const gotUnsure = (report: EarReport, turn: Pick<TurnOut, "heard" | "mood" | "misheard">): boolean =>
  gotThrough(report, turn) && report.words.some(doubtful) && !report.words.some((w) => wordChoice(report, w));

/** He understood, and no listen wrote another word: "not sure" is about our ear, and nothing on the page looks like a mistake. */
export const noDoubtLeft = (report: EarReport, turn: Pick<TurnOut, "heard" | "mood" | "misheard">): boolean =>
  gotThrough(report, turn) &&
  report.words.every((w) => w.verdict !== "unsure" || !!evidence(report, w)?.shown.every((l) => l.says !== "near" && l.says !== "other"));

/** Every word passed. It says what the ear did, and not how well the player spoke. */
export const allHeard = ({ words }: EarReport) => (words.length === 1 ? t("lab.clearOne", { word: words[0]!.meantRoman }) : t("lab.clear", { n: words.length }));

/** Under the tiles: what happened to the open word, or one line about all of them. */
export function EarSays({ ear, busy = ear.mic !== "off", read = false }: { ear: ReturnType<typeof useEar>; busy?: boolean; read?: boolean }) {
  const { game } = useGame();
  const { answer, word, playWord } = ear;
  if (!answer) return null;
  // A word that the ear did not hear well cannot be opened in the tiles, so the first one of them has its evidence here.
  const about = word ?? answer.report.words.find((w) => w.verdict === "unsure");
  // A word that was left out has no place in the clip. Then, and when every word is right, all listens are there.
  const how = about?.verdict === "missing" ? undefined : about;
  return (
    <div className="word-card">
      {word ? (
        <div className="word-lines">
          <WordLines word={word} report={answer.report} dropped={answer.dropped?.includes(ear.open) ?? false} />
        </div>
      ) : (
        !read && <p className="word-lines">{(about && wordChoice(answer.report, about)) ?? notHeard(answer.report) ?? allHeard(answer.report)}</p>
      )}
      {answer.clip && (word || !read) && (
        <button type="button" className="ab-button" data-tone={word?.verdict === "slip" && !ear.asks ? "wrong" : "unsure"} disabled={busy} onClick={playWord}>
          <Icon name="play" size={20} />
          {t("lab.said")}
        </button>
      )}
      <div className="whys">
        {ear.asks && <Why />}
        {(how || evidence(answer.report)) && (
          <HowHeard key={how ? answer.report.words.indexOf(how) : -1} word={how} report={answer.report} onPlay={(clip) => { game.speaker.unlock(); void game.speaker.play(clip); }} />
        )}
      </div>
    </div>
  );
}
