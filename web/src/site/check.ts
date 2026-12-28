// The page for a Kannada speaker: two sounds, ten lines, yes or no. It sends nothing by itself. The answers go back as a
// message from the speaker's own phone, to the person who gave them the link.
import "@fontsource-variable/anek-kannada/index.css";

interface Ask { id: string; own?: string; means: string; sound?: string; picks: string[]; fix?: boolean }
const YES = ["Yes", "No", "Not sure"];
const line = (id: string, own: string, means: string): Ask => ({ id, own, means, picks: YES, fix: true });

/** The clip is a computer voice. What it wanted to say is not on the page: it is in the message, next to the answer. */
const SOUNDS: (Ask & { said: string })[] = [
  { id: "Sound 1", means: "Which word do you hear?", sound: "/listen/look-lizard.mp3", said: "lizard", picks: ["ಹಳ್ಳಿ village", "ಹಲ್ಲಿ lizard", "Not sure"] },
  { id: "Sound 2", means: "Which word do you hear?", sound: "/listen/look-village.mp3", said: "village", picks: ["ಹಳ್ಳಿ village", "ಹಲ್ಲಿ lizard", "Not sure"] },
];
const YOU = [
  line("Line 1", "ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ", "Our village is very far away"),
  line("Line 2", "ನಮಸ್ಕಾರ ಅಣ್ಣ", "Hello, brother"),
  line("Line 3", "ಮೆಜೆಸ್ಟಿಕ್‌ಗೆ ಬರ್ತೀರಾ?", "Will you come to Majestic?"),
  line("Line 4", "ಅಣ್ಣ, ನೂರ ಅರವತ್ತು ರೂಪಾಯಿಗೆ ಬರ್ತೀರಾ?", "Brother, will you come for 160 rupees?"),
  line("Line 5", "ಬೇರೆ ಆಟೋ ನೋಡ್ತೀನಿ", "I will look for another auto"),
];
const DRIVER = [
  line("Line 6", "ಹಲ್ಲಿನಾ?! ನನ್ನ ಆಟೋದಲ್ಲಿ ಹಲ್ಲಿಗೆ ಸೀಟ್ ಇಲ್ಲ!", "A lizard?! There is no seat for a lizard in my auto!"),
  line("Line 7", "ನಮಸ್ಕಾರ, ಬನ್ನಿ ಬನ್ನಿ! ಊರಿಗೆ ಹೊಸಬರಾ?", "Hello, come, come! New in town?"),
  line("Line 8", "ಮೆಜೆಸ್ಟಿಕ್ಕಾ? ಟ್ರಾಫಿಕ್ ನೋಡಿ. ಮುನ್ನೂರು ರೂಪಾಯಿ ಆಗುತ್ತೆ", "Majestic? Look at the traffic. It will be 300 rupees"),
  line("Line 9", "ನೀವು ಕನ್ನಡ ಮಾತಾಡ್ತೀರಾ, ಅದಕ್ಕೆ ನೂರ ತೊಂಬತ್ತು ರೂಪಾಯಿ ಕೊಡಿ", "You speak Kannada, so give 190 rupees"),
  line("Line 10", "ಸರಿ, ನೂರ ಎಪ್ಪತ್ತು ರೂಪಾಯಿ. ಕೂತ್ಕೊಳ್ಳಿ, ಹೋಗೋಣ", "Okay, 170 rupees. Sit down, let us go"),
];
const ABOUT: Ask[] = [
  { id: "Kannada since childhood", means: "Have you spoken Kannada since you were a child?", picks: ["Yes", "No"] },
  { id: "May we count your answers", means: "May we write on our site how many lines you checked, and how many were right? Without your name.", picks: ["Yes", "No"] },
];
const ALL = [...SOUNDS, ...YOU, ...DRIVER, ...ABOUT];

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, set: Record<string, string | boolean> = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  Object.assign(e, set);
  e.append(...kids);
  return e;
};

const form = document.querySelector<HTMLFormElement>("#form")!;
const KEEP = "line-check";
const kept = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(KEEP) ?? "{}"); } catch { return {}; } };
const now = kept();
const voice = new Audio();

function ask(q: Ask): HTMLElement {
  const legend = make("legend");
  if (q.own) legend.append(make("span", { className: "own", lang: "kn", textContent: q.own }));
  legend.append(make("span", { className: q.own ? "means" : "", textContent: q.means }));
  const box = make("fieldset", {}, legend);
  if (q.sound) {
    const play = make("button", { type: "button", className: "btn", textContent: `Play ${q.id.toLowerCase()}` });
    play.onclick = () => { voice.src = q.sound!; void voice.play(); };
    box.append(make("div", { className: "picks" }, play));
  }
  const better = make("label", { className: "better", hidden: now[q.id] !== "No" }, "How would you say it?");
  const words = make("input", { type: "text", name: `${q.id} better`, value: now[`${q.id} better`] ?? "", autocomplete: "off" });
  better.append(words);
  const picks = make("div", { className: "picks" });
  for (const p of q.picks) picks.append(make("label", {}, make("input", { type: "radio", name: q.id, value: p, checked: now[q.id] === p }), p));
  box.append(picks);
  if (q.fix) box.append(better);
  box.oninput = () => {
    for (const [k, v] of new FormData(form)) now[k] = String(v);
    better.hidden = now[q.id] !== "No";
    try { localStorage.setItem(KEEP, JSON.stringify(now)); } catch { /* a private window: the answers stay on the page */ }
    show();
  };
  return box;
}

const message = () => ["Kannada check, Survive India",
  ...SOUNDS.map((q) => `${q.id}: ${now[q.id] ?? "no answer"} (the voice wanted to say: ${q.said})`),
  ...[...YOU, ...DRIVER].map((q) => `${q.id}: ${now[q.id] ?? "no answer"}${now[q.id] === "No" && now[`${q.id} better`] ? `. Better: ${now[`${q.id} better`]}` : ""}`),
  ...ABOUT.map((q) => `${q.id}: ${now[q.id] ?? "no answer"}`)].join("\n");

const send = make("button", { type: "submit", className: "btn main", textContent: "Send my answers" });
const left = make("p", { className: "small-print" });
left.setAttribute("role", "status");
const out = make("pre", { hidden: true });

function show() {
  const open = ALL.filter((q) => !now[q.id]).length;
  left.textContent = open ? `${open} of ${ALL.length} still open. You can send without them.` : "All done. Thank you!";
  if (!out.hidden) out.textContent = message();
}

form.append(
  make("h2", { textContent: "Listen" }), ...SOUNDS.map(ask),
  make("h2", { textContent: "You say this to an auto driver" }), make("p", { className: "lead", textContent: "Would people in Bengaluru say it like this?" }), ...YOU.map(ask),
  make("h2", { textContent: "The driver says this" }), ...DRIVER.map(ask),
  make("h2", { textContent: "About you" }), ...ABOUT.map(ask),
  make("div", { className: "send" }, send, left,
    make("p", { className: "small-print", textContent: "This opens your own apps, for example WhatsApp. Send it to the person who gave you this link. The page itself sends us nothing." }), out),
);
show();

form.onsubmit = async (e) => {
  e.preventDefault();
  const text = message();
  if (navigator.share) {
    try { await navigator.share({ text }); return; } catch (why) { if ((why as Error).name === "AbortError") return; }
  }
  out.hidden = false;
  out.textContent = text;
  const copied = await navigator.clipboard?.writeText(text).then(() => true, () => false);
  left.textContent = copied ? "Copied. Paste it in a message to the person who gave you this link." : "Copy the text below and send it to the person who gave you this link.";
};
