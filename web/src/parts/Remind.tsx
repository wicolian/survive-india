import { t } from "../i18n";
import { googleEntry, saveEntry, type Entry } from "./calendar";

/** The lines come back tomorrow, but only the player can open the page. This puts it in their own calendar: no mail
 *  address, no permission, and we send nothing. */
export function Remind() {
  const entry = (): Entry => {
    const url = `${location.origin}/play/#talk/lines`;
    return { title: t("remind.title"), details: t("remind.open", { url }), url, from: new Date(Date.now() + 86_400_000), minutes: 5 };
  };
  // On Android the link opens the calendar app. An iPhone and a computer open the file.
  return /android/i.test(navigator.userAgent) ? (
    <a className="btn remind" href={googleEntry(entry())} target="_blank" rel="noopener">
      {t("remind.go")}
    </a>
  ) : (
    <button type="button" className="btn remind" onClick={() => saveEntry(entry(), "survive-india.ics")}>
      {t("remind.go")}
    </button>
  );
}
