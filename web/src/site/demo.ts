// The game runs in the phone only after a tap: it is heavy, and a tap lets it play sound.
const start = document.querySelector<HTMLButtonElement>("[data-watch]")!;
const phone = document.querySelector<HTMLElement>(".phone")!;
const words = document.querySelector<HTMLElement>(".demo-words")!;
start.hidden = false;
start.onclick = () => {
  const frame = document.createElement("iframe");
  frame.src = "/play/?watch=1";
  frame.title = "One ride in Bengaluru that plays by itself";
  frame.allow = "autoplay";
  frame.tabIndex = 0;
  phone.querySelector("iframe")?.remove();
  phone.append(frame);
  phone.dataset.on = "";
  start.textContent = "Start again";
  start.classList.remove("main");
  words.querySelector("[data-try]")!.classList.add("main");
  phone.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  frame.focus();
};
