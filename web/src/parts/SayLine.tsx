import type { Lang, SayOut } from "../contract";
import { useGame } from "../game/live";
import { htmlLang, t } from "../i18n";
import { Icon } from "./Icon";

/** A line that was made for the player: what they asked, how to say it, and two sounds. */
export function SayLine({ line, lang, busy, play }: { line: SayOut; lang: Lang; busy: boolean; play?: (sound: string) => void }) {
  const { game } = useGame();
  const hear = play ?? ((sound: string) => void game.speaker.play(sound));
  return (
    <div className="hint say-line">
      <p className="cue">{t("say.asked", { line: line.heard })}</p>
      <p className="say">{line.roman}</p>
      <p className="say-own" lang={htmlLang(lang)}>
        {line.text}
      </p>
      {/* It is made from the line above, so it can differ from what was asked. */}
      <p className="say-means">{t("say.back", { line: line.meaning })}</p>
      {line.audio && (
        <div className="ab">
          <button type="button" className="ab-button" data-tone="right" disabled={busy} onClick={() => hear(line.audio!)}>
            <Icon name="play" size={20} />
            {t("say.hear")}
          </button>
          {line.slow && (
            <button type="button" className="ab-button" data-tone="unsure" disabled={busy} onClick={() => hear(line.slow!)}>
              <Icon name="play" size={20} />
              {t("say.slow")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
