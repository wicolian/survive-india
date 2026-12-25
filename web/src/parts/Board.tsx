import type { Lang } from "../contract";
import { htmlLang } from "../i18n";

/** How each city writes its own name. A city that is not here shows its Roman name only. */
const NAMES: Record<string, { own: string; roman: string }> = {
  bengaluru: { own: "ಬೆಂಗಳೂರು", roman: "Bengaluru" },
  chennai: { own: "சென்னை", roman: "Chennai" },
  hyderabad: { own: "హైదరాబాద్", roman: "Hyderabad" },
  mumbai: { own: "मुंबई", roman: "Mumbai" },
  delhi: { own: "दिल्ली", roman: "Delhi" },
  kolkata: { own: "কলকাতা", roman: "Kolkata" },
  kochi: { own: "കൊച്ചി", roman: "Kochi" },
  ahmedabad: { own: "અમદાવાદ", roman: "Ahmedabad" },
  amritsar: { own: "ਅੰਮ੍ਰਿਤਸਰ", roman: "Amritsar" },
  bhubaneswar: { own: "ଭୁବନେଶ୍ୱର", roman: "Bhubaneswar" },
};

/** The first letter of each language's own name. */
export const LETTERS = {
  "kn-IN": "ಕ", "hi-IN": "हि", "ta-IN": "த", "te-IN": "తె", "ml-IN": "മ",
  "mr-IN": "म", "bn-IN": "বা", "gu-IN": "ગુ", "pa-IN": "ਪੰ", "od-IN": "ଓ",
} satisfies Partial<Record<Lang, string>>;

/** The order of a trip around the country. Bengaluru is near the middle, so there is a city on each side of it. */
const ROUTE = ["amritsar", "delhi", "ahmedabad", "mumbai", "hyderabad", "bengaluru", "kochi", "chennai", "bhubaneswar", "kolkata"];
const stop = (city: string) => (ROUTE.indexOf(city) + 1 || ROUTE.length + 1);
export const byRoute = (a: { city: string }, b: { city: string }) => stop(a.city) - stop(b.city);

export const cityName = (city: string) => NAMES[city]?.roman ?? city.charAt(0).toUpperCase() + city.slice(1);
export const cityOwnName = (city: string) => NAMES[city]?.own;

/** A name board, painted by hand: cream letters with a red shade on bus-stop green. `line` replaces the Roman name. */
export function Board({ city, lang, line }: { city: string; lang: Lang; line?: string | undefined }) {
  const own = cityOwnName(city);
  return (
    <span className="board">
      {own && (
        <b lang={htmlLang(lang)} aria-hidden="true">
          {own}
        </b>
      )}
      <span>{line ?? cityName(city)}</span>
    </span>
  );
}
