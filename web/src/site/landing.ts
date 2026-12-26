import { say } from "./literal/hero";
import "./literal/own";
import "./literal/game";

// A name board: the hero shows the line of that city. Without a script the same address does it.
for (const a of document.querySelectorAll<HTMLAnchorElement>(".boards a")) {
  a.onclick = (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    say(new URLSearchParams(a.search).get("line")!);
  };
}
