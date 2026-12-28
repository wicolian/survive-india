import { canMishear, inDoubt } from "../ear/doubt";
import { useGame } from "../game/live";
import { pieceName, type RideSlip } from "../game/store";
import { t } from "../i18n";
import { TwoTakes } from "../takes/TwoTakes";

/** The word went wrong, and later it came out right, both in the player's own voice from the microphone. A file or a computer
 *  voice can be anybody, so it never makes this pair. */
export const changed = (slip: RideSlip) => slip.fixed && !!slip.before.clip.live && !!slip.now?.clip.live;

export function certainMiss(slip: RideSlip) {
  const w = slip.miss?.word;
  return w?.verdict === "slip" && !!w.heard && w.heard !== slip.word.meant && !inDoubt(w) && !canMishear(slip.report) && !slip.open;
}

/** Play only the player's clips here. The example is a separate action above them. */
export function Attempts({ slip }: { slip: RideSlip }) {
  const { game, state } = useGame();
  const { word, now, miss } = slip;
  const last = now ? "now" : "miss";
  const uncertain = !now && !certainMiss(slip);
  const heard = miss?.word;
  const known = heard?.heard && heard.heard !== word.meant && heard.verdict !== "missing";
  const meaning = heard?.slip?.heardMeaning ?? (heard?.heard === word.heard ? word.slip?.heardMeaning : undefined);
  return (
    <TwoTakes
      lang={slip.lang}
      busy={state.mic !== "off"}
      first={{
        label: t("ear.playBefore"), roman: word.heardRoman, text: word.heard, meaning: word.slip?.heardMeaning,
        tone: slip.open || inDoubt(word) || canMishear(slip.report) ? "unsure" : "wrong",
      }}
      last={{
        label: t("ear.playNow"),
        roman: now ? word.meantRoman : known ? heard.heardRoman : t("listen.unsure"),
        text: now ? word.meant : known ? heard.heard : "",
        meaning: now ? word.slip?.meantMeaning : known ? meaning : undefined,
        tone: now ? "right" : uncertain ? "unsure" : "wrong",
      }}
      playing={state.playing === pieceName(slip, "before") ? "first" : state.playing === pieceName(slip, last) ? "last" : null}
      onPlay={(which) => void game.playSlip(slip, which === "first" ? "before" : last)}
    />
  );
}
