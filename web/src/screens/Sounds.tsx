import type { SlipKind } from "../contract";
import { useGame } from "../game/live";
import type { FixedSound } from "../game/store";
import { htmlLang, t } from "../i18n";
import { closePage } from "../pages";
import { PageTop } from "./EarPage";

/** The sounds that were red once and are green now. Kept on this phone only. */
export function Sounds() {
  const { state } = useGame();
  const families = new Map<SlipKind, FixedSound[]>();
  for (const s of state.sounds) families.set(s.kind, [...(families.get(s.kind) ?? []), s]);
  return (
    <main className="page">
      <PageTop title={t("page.sounds")} />
      <h1>{t(families.size ? "sounds.title" : "sounds.none")}</h1>
      <p className="lead">{t(families.size ? "sounds.lead" : "sounds.noneBody")}</p>
      {families.size === 0 && (
        <button type="button" className="btn main" onClick={closePage}>
          {t("sounds.go")}
        </button>
      )}
      {[...families].map(([kind, words]) => (
        <section key={kind} className="family">
          <h2>{t(`kind.${kind}`)}</h2>
          <p>{t(`kind.${kind}.how`)}</p>
          <ul className="fixed-words">
            {words.map((w) => (
              <li key={w.lang + w.meant}>
                <b lang={htmlLang(w.lang)}>{w.meant}</b> {w.roman}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}
