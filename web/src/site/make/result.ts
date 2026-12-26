// The page of the rematch, from content/rematch/result.json. The words must fit a bad result as well as a good one, so each
// claim here is a comparison of two counts. Groups are small: counts only, never a percentage.
import { esc } from "./markdown";

const PLAN = "https://github.com/wicolian/survive-india/blob/main/docs/rematch.md";

/** Right, and heard. */
type Count = [right: number, heard: number];
type Round = "before" | "after" | "next_day";
type Table = Record<"village" | "stool", Record<Round, Count>>;
type Says = "meant" | "near" | "neither" | "unsure";
interface Group { people: number; judges: Table; each: Record<string, Table>; ear: Table }
interface Clip { line: string; audio: string; judges: Record<string, Says> }
export interface Result {
  from: string;
  to: string;
  people: { started: number; finished: number; deleted: number };
  notJudged: number;
  notChecked: number;
  computerVoices: Record<string, Count>;
  groups: { new?: Group; knew?: Group; stopped?: Group };
  pairs: { before: Clip[]; next_day: Clip[] }[];
}
type Lines = Record<string, { roman: string; en: string }>;

const ROUNDS: [Round, string][] = [["before", "Before"], ["after", "After practice"], ["next_day", "Next day"]];
const of = ([right, heard]: Count) => `${right} of ${heard}`;
const some = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;
/** More right than before, also when one of the days has fewer recordings. */
const better = (t: Record<Round, Count>) => t.next_day[0] * t.before[1] > t.before[0] * t.next_day[1];
/** The page opens with the people who were new to the sound. Only when there is nobody like that it opens with the others. */
const first = (r: Result) => r.groups.new ?? r.groups.knew;

/** The first line of the page. When the next day was not better, it says so. */
export function verdict(r: Result): [string, string?] {
  const t = first(r)?.judges.village;
  if (!t) return ["Nobody finished the second day, so there is no result."];
  return [better(t) ? `Next day: ${of(t.next_day)} right.` : `The next day was not better: ${of(t.next_day)} right.`, `Before: ${of(t.before)}.`];
}

/** The line of the first page. */
export const resultLine = (r: Result) =>
  `<p class="small-print">We tested one word with ${some(r.people.started, "friend", "friends")} over two days. ${verdict(r).filter(Boolean).join(" ")} <a class="text-link" href="/rematch/result/">See the whole test</a></p>`;

/** The same line on the Hindi front page. The page of the test itself is English. */
export function resultLineHindi(r: Result): string {
  const t = first(r)?.judges.village, right = ([n, all]: Count) => `${all} में से ${n} सही`;
  const said = !t ? "दूसरे दिन तक कोई नहीं पहुँचा, इसलिए कोई नतीजा नहीं है।" : `${better(t) ? "अगले दिन" : "अगले दिन सुधार नहीं हुआ"}: ${right(t.next_day)}। पहले: ${right(t.before)}।`;
  return `<p class="small-print">हमने ${r.people.started} ${r.people.started === 1 ? "दोस्त" : "दोस्तों"} के साथ एक शब्द की दो दिन जाँच की। ${said} <a class="text-link" href="/rematch/result/">पूरी जाँच देखिए (अंग्रेज़ी में)</a></p>`;
}

const date = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(`${iso}T00:00Z`).toLocaleDateString("en-GB", { timeZone: "UTC", ...o });
const LONG = { day: "numeric", month: "long", year: "numeric" } as const;
const dates = ({ from, to }: Result) => {
  if (from === to) return `on ${date(to, LONG)}`;
  const start = from.slice(0, 7) === to.slice(0, 7) ? { day: "numeric" } as const : from.slice(0, 4) === to.slice(0, 4) ? { day: "numeric", month: "long" } as const : LONG;
  return `from ${date(from, start)} to ${date(to, LONG)}`;
};

/** One tile for each recording, so that a person can count them. */
function tiles(t: Record<Round, Count>, judges: number): string {
  const row = ([round, name]: [Round, string]) => {
    const [right, heard] = t[round];
    return `<div><dt>${name}</dt><dd><b>${of(t[round])}</b><span class="tiles" aria-hidden="true">${Array.from({ length: heard }, (_, i) => `<i${i < right ? " data-right" : ""}></i>`).join("")}</span></dd></div>`;
  };
  const who = judges === 1 ? "the judge" : judges === 2 ? "both judges" : "all judges";
  return `<figure class="days-heard"><dl>${ROUNDS.map(row).join("")}</dl>
    <figcaption class="small-print">One tile is one sentence. <span class="mark" data-right></span>&nbsp;Filled: ${who} heard haLLi, village. <span class="mark"></span>&nbsp;Empty: something else, or not sure.</figcaption></figure>`;
}

/** The counts of some listeners. Each word is a group of rows, or one row when only one listens. */
function table(name: string, listeners: [string, Table][]): string {
  const words = [["village", "haLLi, village", "practised"], ["stool", "maNe, low stool", "not practised"]] as const;
  const head = `<thead><tr><th scope="col">${listeners.length === 1 ? "Word" : "Heard by"}</th>${ROUNDS.map(([, n]) => `<th scope="col">${n}</th>`).join("")}</tr></thead>`;
  const cells = (t: Table[keyof Table]) => ROUNDS.map(([round, when]) => `<td data-when="${when}">${t[round][1] ? of(t[round]) : "none"}</td>`).join("");
  const body = words.map(([word, title, note]) =>
    listeners.length === 1
      ? `<tbody><tr class="alone"><th scope="row">${title} <small>${note}</small></th>${cells(listeners[0]![1][word])}</tr></tbody>`
      : `<tbody><tr class="word"><th scope="rowgroup" colspan="${ROUNDS.length + 1}">${title}: ${note}</th></tr>${listeners.map(([who, t]) => `<tr><th scope="row">${who}</th>${cells(t[word])}</tr>`).join("")}</tbody>`,
  );
  return `<table><caption class="sr">${name}</caption>${head}${body.join("")}</table>`;
}

function judgeRows(g: Group): [string, Table][] {
  const each = Object.entries(g.each);
  if (each.length === 1) return [["The judge", g.judges]];
  return [[each.length === 2 ? "Both" : "All", g.judges], ...each.map(([j, t]): [string, Table] => [`Judge ${esc(j)}`, t])];
}

/** What the word that nobody practised can tell about this result. */
function compared(g: Group): string {
  const { village, stool } = g.judges;
  if (!stool.before[1] || !stool.next_day[1]) return "";
  if (!better(village)) return "";
  return better(stool)
    ? "<p>maNe got better too, and nobody practised it. So the practice may not be the reason.</p>"
    : "<p>maNe did not get better, and nobody practised it. That fits the practice. It does not prove it.</p>";
}

const HEARD: Record<Says, string> = { meant: "heard village", near: "heard lizard", neither: "heard another word", unsure: "was not sure" };

function heard(says: Record<string, Says>): string {
  const all = Object.entries(says);
  if (!all.length) return "No judge has heard this yet";
  if (all.length === 1) return `The judge ${HEARD[all[0]![1]]}`;
  if (all.length === 2 && all[0]![1] === all[1]![1]) return all[0]![1] === "unsure" ? "Both judges were not sure" : `Both judges ${HEARD[all[0]![1]]}`;
  return all.map(([j, s]) => `${esc(j)} ${HEARD[s]}`).join(", ");
}

function pairs(r: Result, lines: Lines, here: boolean): string {
  if (!r.pairs.length) return "<p>No friend here said yes to a public recording. So there is nothing to play. The counts above have all of them.</p>";
  if (!here) return "<p>The recordings are not in this copy of the site. We keep them out of the public code, and we delete them after 31 January 2027. The counts above have all of them.</p>";
  const clip = (c: Clip, when: string) => {
    const line = lines[c.line]!;
    const all = Object.values(c.judges);
    return `<li>
          <audio controls preload="none" src="${esc(c.audio)}" aria-label="${when}: ${esc(line.en)}"></audio>
          <p><span lang="kn-Latn">${esc(line.roman)}</span><small>${esc(line.en)}</small><small><span class="mark"${all.length && all.every((s) => s === "meant") ? " data-right" : ""}></span> ${heard(c.judges)}</small></p>
        </li>`;
  };
  const people = first(r)!.people;
  return `<p>${r.pairs.length === people ? (people === 1 ? "This friend said yes to this page." : `All ${people} friends said yes to this page.`) : `${r.pairs.length} of the ${people} friends said yes to this page.`} Here is each time they said haLLi, before and on the next day. No recording is left out.</p>
      <ol class="pairs">${r.pairs.map((p, i) => `<li><h3>Friend ${i + 1}</h3><div>
        <section aria-label="Friend ${i + 1}, before"><h4>Before</h4><ul>${p.before.map((c) => clip(c, "Before")).join("")}</ul></section>
        <section aria-label="Friend ${i + 1}, next day"><h4>Next day</h4><ul>${p.next_day.map((c) => clip(c, "Next day")).join("")}</ul></section>
      </div></li>`).join("")}</ol>`;
}

/** `here`: the recordings are in web/public. They never go into git, so a clone does not have them. */
export function resultPage(r: Result, lines: Lines, here: boolean): string {
  const g = first(r);
  const { new: fresh, knew, stopped } = r.groups;
  const judges = Object.keys((g ?? stopped)?.each ?? {});
  // "7 of 12" stays on one line.
  const [top, below] = verdict(r).map((t) => t?.replace(/(\d+) of (\d+)/, "$1&nbsp;of&nbsp;$2"));
  const { started, finished, deleted } = r.people;
  const who = g && `${some(g.people, "friend", "friends")}${fresh ? "" : " who already spoke a language with this sound"} said haLLi, village, in new sentences each time. With a flat tongue it is halli, lizard. ${judges.length === 1 ? "A judge" : "Judges"} who did not know the day said what they heard.`;
  const part = (title: string, body: string) => `<section class="part"><h2>${title}</h2>${body}</section>`;
  const voices = Object.entries(r.computerVoices).map(([j, n]) => `${judges.length === 1 ? "The judge" : `Judge ${esc(j)}`} got ${of(n)} right.`).join(" ");
  const kept = [
    `${some(started, "person", "people")} said yes to the test. It ran ${dates(r)}. ${finished} finished the second day.`,
    deleted ? `${deleted} deleted all recordings.` : "",
    fresh && knew ? `${knew.people} of them already spoke a language with this sound. We count them apart.` : "",
    r.notJudged ? `${some(r.notJudged, "recording has", "recordings have")} no judge yet, and no count has them.` : "",
  ].filter(Boolean).join(" ");

  return `<main id="main" class="page result">
    <div class="top-line">
      <div><h1>${top}${below ? ` <span>${below}</span>` : ""}</h1>${who ? `<p>${who}</p>` : ""}</div>
      ${g ? tiles(g.judges.village, judges.length) : ""}
      <p class="kept">${kept}</p>
    </div>
    ${g ? `<div class="two">
      ${part(judges.length === 1 ? "What the judge heard" : "What the judges heard", `${table("What the judges heard, right of all", judgeRows(g))}${compared(g)}${voices ? `<p class="small-print">To check the ears of ${judges.length === 1 ? "the judge" : "the judges"}, we mixed in computer voices with a known word. ${voices}</p>` : ""}`)}
      ${part("What our software heard", `${table("What the ear heard, right of all", [["The ear", g.ear]])}<p>The ear is our speech check. We never mix its counts with the judges.${r.notChecked ? ` ${some(r.notChecked, "recording is", "recordings are")} not checked yet.` : ""}</p>`)}
    </div>` : ""}
    ${(fresh && knew) || stopped ? `<div class="two">
    ${fresh && knew ? part("People who knew the sound before", `<p>${some(knew.people, "friend", "friends")} already spoke a language with this sound.</p>${table("People who knew the sound before, right of all", [...judgeRows(knew), ["The ear", knew.ear]])}`) : ""}
    ${stopped ? part("People who did not finish", `<p>${some(stopped.people, "person", "people")} recorded something and did not finish the second day.</p>${table("People who did not finish, right of all", [...judgeRows(stopped), ["The ear", stopped.ear]])}`) : ""}
    </div>` : ""}
    ${g ? part("Hear it", pairs(r, lines, here)) : ""}
    <div class="two">
      ${part("How we did it", `<ol class="steps">
        <li>A friend heard a sentence once and said it. Three sentences: two with haLLi, one with maNe.</li>
        <li>Then they practised haLLi, and not maNe.</li>
        <li>After the practice, they said three new sentences.</li>
        <li>On the next day they said three more, with no practice first.</li>
        <li>Judges heard everything in a mixed order. They saw no person and no day.</li>
      </ol>`)}
      ${part("What this cannot say", `<ul class="limits">
        <li>Few people took part. Luck alone can move these counts.</li>
        <li>They are friends of the person who made this.</li>
        <li>It is one sound of one language.</li>
        <li>No other group did the same without the practice.</li>
        <li>It was one night. We do not know about a week.</li>
      </ul>
      <p><a class="text-link" href="${PLAN}">Read the plan of the test</a></p>`)}
    </div>
  </main>`;
}
