import { PAGE } from "./words";

/** `lang`: the name is in its own script. `small`: a second word, in grey. */
interface Choice { name: string; lang?: string; small?: string }

/** A modal list of buttons. The browser handles focus containment, Escape and return focus. */
export function languageList(trigger: HTMLButtonElement, labels: (string | Choice)[], current: () => number, select: (index: number) => void, title = PAGE === "hi" ? "भाषा चुनिए" : "Choose a language") {
  const dialog = document.createElement("dialog");
  dialog.className = "languages";
  dialog.setAttribute("aria-label", title);
  const header = document.createElement("header");
  const close = document.createElement("button");
  close.textContent = "×";
  close.setAttribute("aria-label", PAGE === "hi" ? "बंद करें" : "Close");
  close.onclick = () => dialog.close();
  header.append(title, close);
  dialog.append(header);
  const choices = labels.map((label, i) => {
    const option = document.createElement("button");
    const { name, lang = "", small } = typeof label === "string" ? { name: label } as Choice : label;
    option.append(Object.assign(document.createElement("span"), { textContent: name, lang }), ...(small ? [Object.assign(document.createElement("small"), { textContent: small })] : []));
    option.onclick = () => {
      dialog.close();
      select(i);
    };
    dialog.append(option);
    return option;
  });
  dialog.onkeydown = (event) => {
    const i = choices.findIndex((b) => b === event.target);
    const end = choices.length - 1;
    const target = { ArrowDown: Math.min(i + 1, end), ArrowUp: Math.max(0, i - 1), Home: 0, End: end }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    choices[target]?.focus();
  };
  document.body.append(dialog);
  trigger.onclick = () => {
    choices.forEach((b, i) => {
      b.setAttribute("aria-pressed", String(i === current()));
      b.autofocus = i === current();
    });
    dialog.showModal();
  };
}
