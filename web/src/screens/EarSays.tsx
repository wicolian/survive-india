import type { EarReport } from "../contract";
import type { useEar } from "../ear/useEar";
import { t } from "../i18n";
import { Icon } from "../parts/Icon";
import { Why, WordLines } from "../parts/WordLines";

/** A word that was not heard well is never called right, and never a slip. */
export function notHeard({ words }: EarReport): string | null {
  const unsure = words.filter((w) => w.verdict === "unsure");
  if (!unsure.length) return null;
  if (unsure.length === words.length) return t("lab.unsure");
  return unsure.length === 1 ? t("ear.notHeard", { word: unsure[0]!.meantRoman }) : t("ear.notHeardSome");
}

/** Under the tiles: what happened to the open word, or one line about all of them. */
export function EarSays({ ear, busy = ear.mic !== "off", read = false }: { ear: ReturnType<typeof useEar>; busy?: boolean; read?: boolean }) {
  const { answer, word, playWord } = ear;
  if (!answer) return null;
  return (
    <div className="word-card">
      {word ? (
        <div className="word-lines">
          <WordLines word={word} report={answer.report} dropped={answer.dropped?.includes(ear.open) ?? false} />
        </div>
      ) : (
        !read && <p className="word-lines">{notHeard(answer.report) ?? t("lab.clear")}</p>
      )}
      {answer.clip && (word || !read) && (
        <button type="button" className="ab-button" data-tone={word?.verdict === "slip" && !ear.asks ? "wrong" : "unsure"} disabled={busy} onClick={playWord}>
          <Icon name="play" size={20} />
          {t("lab.said")}
        </button>
      )}
      {ear.asks && <Why />}
    </div>
  );
}
