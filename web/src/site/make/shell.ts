// The parts that every page of the site has: the head, the top bar and the footer.
import { esc } from "./markdown";

const ORIGIN = "https://survive.kelashik.in";
const REPO = "https://github.com/wicolian/survive-india";

/** The front page has two languages, each with its own address. The other pages are English. */
export type Tongue = "en" | "hi";
const HOME = { en: "/", hi: "/hi/" };
const ALT = "An auto driver in Bengaluru looks at a green lizard. A learner said halli, lizard, and wanted to say haLLi, village.";

export interface Head { title?: string; description?: string; path?: string; image?: string; index?: string }

export function head({ title = "Survive India", description = "", path = "/", image = "/site/share.jpg", index = "yes" }: Head, lang: Tongue = "en", say = (text: string) => text): string {
  const t = esc(say(title));
  const d = esc(say(description));
  const both = path === HOME.en;
  if (both) path = HOME[lang];
  return `<meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <title>${t}</title>
    <meta name="description" content="${d}" />
    ${index === "no" ? '<meta name="robots" content="noindex" />' : `<link rel="canonical" href="${ORIGIN}${path}" />`}${both ? `
    <link rel="alternate" hreflang="en" href="${ORIGIN}${HOME.en}" />
    <link rel="alternate" hreflang="hi" href="${ORIGIN}${HOME.hi}" />
    <link rel="alternate" hreflang="x-default" href="${ORIGIN}${HOME.en}" />` : ""}
    <meta name="color-scheme" content="light dark" />
    <meta name="theme-color" content="#15101a" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Survive India" />
    <meta property="og:title" content="${t}" />
    <meta property="og:description" content="${d}" />
    <meta property="og:url" content="${ORIGIN}${path}" />
    <meta property="og:image" content="${ORIGIN}${image}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="${esc(say(ALT))}" />
    <meta name="twitter:card" content="summary_large_image" />
    <link rel="icon" href="/icon.svg" type="image/svg+xml" />
    <link rel="apple-touch-icon" href="/icon-180.png" />
    <link rel="manifest" href="/manifest.webmanifest" />
    <style>html{background:#15101a}</style>
    <link rel="stylesheet" href="/src/site/site.css" />`;
}

const PLACES = [
  { id: "docs", href: "/docs/", name: "Docs" },
  { id: "demo", href: "/demo/", name: "Demo" },
  { id: "developers", href: "/developers/", name: "Developers" },
  { id: "account", href: "/account/", name: "My progress" },
];

/** The same page in the other language. Nobody is sent there by the language of the browser: it is a link. */
const OTHER = { en: { lang: "hi", name: "हिन्दी" }, hi: { lang: "en", name: "English" } } as const;
const other = (lang: Tongue, look = "") => `<a${look} href="${HOME[OTHER[lang].lang]}" lang="${OTHER[lang].lang}" hreflang="${OTHER[lang].lang}">${OTHER[lang].name}</a>`;

export function top(now = "", lang: Tongue = "en"): string {
  const links = PLACES.map((p) => `<li data-place="${p.id}"><a href="${p.href}"${p.id === now ? ' aria-current="page"' : ""}>${p.name}</a></li>`).join("");
  return `<a class="skip" href="#main">Go to the text</a>
    <header class="top on-street">
      <a class="brand" href="${HOME[lang]}"${now === "home" ? ' aria-current="page"' : ""}><img src="/icon.svg" alt="" width="28" height="28" />Survive India</a>
      <nav aria-label="Site"><ul>${links}</ul></nav>${now === "home" ? `
      ${other(lang, ' class="tongue"')}` : ""}
      <a class="btn small" href="/play/">Play now</a>
    </header>`;
}

export function foot(now = "", lang: Tongue = "en"): string {
  return `<footer class="foot on-street">
      <div class="foot-in">
        <p>Survive India. Made for the Sarvam year-end hackathon, December 2026.</p>
        <nav aria-label="More"><ul>
          <li><a href="/play/">Play</a></li>
          <li><a href="/demo/">Demo</a></li>
          <li><a href="/docs/">Docs</a></li>
          <li><a href="/developers/">Developers</a></li>
          <li><a href="/account/">My progress</a></li>
          <li><a href="/privacy/">Privacy</a></li>
          <li><a href="${REPO}">Code on GitHub</a></li>${now === "home" ? `
          <li>${other(lang)}</li>` : ""}
        </ul></nav>
      </div>
    </footer>`;
}
