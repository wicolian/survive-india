import type { Lang } from "../contract";
import { useGame } from "../game/live";
import { languageName, t } from "../i18n";

/** What a slip does in this language. Strict only where tests with real people proved the ear. */
export function EarRule({ lang }: { lang: Lang }) {
  const { state } = useGame();
  const rule = state.scenes?.find((s) => s.lang === lang)?.ear;
  return rule ? <p className="note ear-rule">{t(`ear.${rule}`, { language: languageName(lang, state.ui) })}</p> : null;
}
