import { uiLangs } from "../i18n";

/** Keep the wish and the sealed talk out of request URLs. Only a seal can open a talk
 *  automatically. An unplanned wish waits for the player to tap it. */
export function talkLink(part: string) {
  if (!part.startsWith("lang=") || part.length > 32000) return null;
  const fields = new URLSearchParams(part);
  const lang = uiLangs.find((l) => l !== "en-IN" && l === fields.get("lang"));
  const ui = uiLangs.find((l) => l === fields.get("ui"));
  if (!lang || !ui) return null;
  const ready = fields.get("ready");
  if (ready && /^[A-Za-z0-9_-]+$/.test(ready)) return { lang, ui, ready };
  const raw = fields.get("wish");
  if (!raw || raw.length > 1600) return null;
  try {
    const bytes = Uint8Array.from(atob(raw.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
    const wish = new TextDecoder("utf-8", { fatal: true }).decode(bytes).trim();
    if (wish && [...wish].length <= 300) return { lang, ui, wish };
  } catch { /* A broken link leaves the usual question open. */ }
  return null;
}
