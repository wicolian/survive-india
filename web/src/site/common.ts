/** Copy buttons and tabs, for every page with code. The page is complete without them. */
export function code(root: ParentNode = document) {
  for (const button of root.querySelectorAll<HTMLButtonElement>(".copy[hidden]")) {
    button.hidden = false;
    button.addEventListener("click", async () => {
      const block = button.closest(".code")!.querySelector("code")!;
      const done = await copy(block.textContent ?? "");
      if (!done) getSelection()?.selectAllChildren(block);
      button.textContent = done ? "Copied" : "Selected";
      setTimeout(() => (button.textContent = "Copy"), 1600);
    });
  }
  for (const tabs of root.querySelectorAll<HTMLElement>("[data-tabs]:not([data-on])")) makeTabs(tabs);
}

export const copy = (text: string) => navigator.clipboard?.writeText(text).then(() => true, () => false) ?? Promise.resolve(false);

function makeTabs(tabs: HTMLElement) {
  const panels = [...tabs.querySelectorAll<HTMLElement>(":scope > section")];
  const row = document.createElement("div");
  row.className = "tab-row";
  row.setAttribute("role", "tablist");
  row.setAttribute("aria-label", "Language");
  const buttons = panels.map((panel, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.id = `${panel.id}-tab`;
    b.textContent = panel.getAttribute("aria-label");
    b.setAttribute("role", "tab");
    b.setAttribute("aria-controls", panel.id);
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("aria-labelledby", b.id);
    b.onclick = () => show(i);
    return b;
  });
  const show = (n: number, focus = false) => {
    panels.forEach((p, i) => (p.hidden = i !== n));
    buttons.forEach((b, i) => {
      b.setAttribute("aria-selected", String(i === n));
      b.tabIndex = i === n ? 0 : -1;
    });
    if (focus) buttons[n]!.focus();
  };
  row.onkeydown = (e) => {
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: buttons.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    show((to + buttons.length) % buttons.length, true);
  };
  row.append(...buttons);
  tabs.prepend(row);
  tabs.dataset.on = "";
  show(0);
}
