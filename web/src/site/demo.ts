// The game runs in the phone only after a tap: it is heavy, and a tap lets it play sound.
const start = document.querySelector<HTMLButtonElement>("[data-watch]")!;
const phone = document.querySelector<HTMLElement>(".phone")!;
const words = document.querySelector<HTMLElement>(".demo-words")!;
start.hidden = false;
// The game gets the size of a real phone, 390 points wide, and the frame is made smaller to fit.
new ResizeObserver(([size]) => phone.style.setProperty("--zoom", String(size!.contentRect.width / 390))).observe(phone);
start.onclick = () => {
  const frame = document.createElement("iframe");
  frame.src = "/play/?watch=1&go=1"; // go: the person has tapped once already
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
