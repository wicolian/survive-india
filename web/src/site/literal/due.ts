// Day two: the lines of an own talk that wait today. Somebody with no such line sees the page as it always was.
import { cards, goalOf } from "../../talk/cards";
import { dueLines } from "../../talk/lines";
import { words } from "./words";

const row = document.querySelector<HTMLElement>("[data-due]")!;
function show() {
  const due = dueLines();
  row.hidden = !due.length;
  if (!due.length) return;
  row.querySelector("b")!.textContent = words.due(due.length);
  row.querySelector("span")!.textContent = goalOf(cards(), due) ?? "";
}
show();
// A phone keeps the page open overnight, and "back" from the lines shows it as it was before.
document.addEventListener("visibilitychange", () => { if (!document.hidden) show(); });
addEventListener("pageshow", (e) => { if (e.persisted) show(); });
