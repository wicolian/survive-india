// Three colours for code: words of the language, text in quotes, and comments. The rest stays as it is.

const WORDS: Record<string, string> = {
  js: "import from export const let await async function return if else for of new throw try catch true false null undefined",
  ts: "import from export const let await async function return if else for of new throw try catch interface type true false null undefined",
  python: "import from def return if elif else for in with as not and or is None True False print raise try except class",
  rust: "use let mut fn pub struct impl match if else for in return async await true false",
  json: "true false null",
  bash: "export cd curl git npm npx node python python3 pip cargo claude ffmpeg sudo",
};
WORDS.toml = WORDS.yaml = WORDS.json = "true false null";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function colour(lang: string, code: string): string {
  const words = WORDS[lang];
  if (!words) return esc(code);
  const comment = lang === "js" || lang === "ts" || lang === "rust" ? "\\/\\/[^\\n]*" : lang === "json" ? "(?!)" : "(?<=^|\\s)#[^\\n]*";
  const token = new RegExp(`(${comment})|("(?:\\\\.|[^"\\\\])*"|'(?:\\\\.|[^'\\\\\\n])*'|\`(?:\\\\.|[^\`\\\\])*\`)|(?<![\\w.$-])(${words.split(" ").join("|")})(?![\\w-])`, "gm");
  let html = "";
  let at = 0;
  for (const m of code.matchAll(token)) {
    html += esc(code.slice(at, m.index)) + `<i class="${m[1] ? "c" : m[2] ? "s" : "k"}">${esc(m[0])}</i>`;
    at = m.index + m[0].length;
  }
  return html + esc(code.slice(at));
}
