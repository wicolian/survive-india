import { onePlayer } from "../one-player";

// Without JavaScript the browser shows its own player for each recording. Here it gets one button, and one plays at a time.
onePlayer(() => null);

const ICONS = { play: "M8 5.5v13l10.5-6.5z", stop: "M7 7h10v10H7z" };

for (const audio of document.querySelectorAll<HTMLAudioElement>(".pairs audio")) {
  const name = audio.getAttribute("aria-label")!;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "hear";
  button.innerHTML = `<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true"><path/></svg>`;
  const show = (on: boolean) => {
    button.toggleAttribute("data-on", on);
    button.setAttribute("aria-label", `${on ? "Stop" : "Play"}. ${name}`);
    button.querySelector("path")!.setAttribute("d", on ? ICONS.stop : ICONS.play);
  };
  const note = document.createElement("small");
  note.setAttribute("role", "status");
  audio.parentElement!.querySelector("p")!.append(note);
  audio.onplay = () => show(true);
  audio.onpause = audio.onended = () => show(false);
  button.onclick = () => {
    if (!audio.paused) return audio.pause();
    note.textContent = "";
    audio.currentTime = 0;
    audio.play().catch((e: unknown) => {
      show(false);
      // Another recording started first. That is no fault.
      if (e instanceof DOMException && e.name === "AbortError") return;
      note.textContent = "This did not play. Check your connection and tap again.";
      audio.load();
    });
  };
  show(false);
  audio.controls = false;
  audio.before(button);
}
