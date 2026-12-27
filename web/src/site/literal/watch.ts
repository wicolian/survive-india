// "Watch": the film beside the button starts with its sound. Without this script the link opens the film alone.
for (const part of document.querySelectorAll<HTMLElement>(".part:has([data-watch])")) {
  const film = part.querySelector("video")!;
  // A machine with no working sound output stops the film with an error. It then goes on once more, without the sound.
  film.addEventListener("error", () => {
    const at = film.currentTime;
    film.muted = true;
    film.load();
    film.currentTime = at;
    void film.play().catch(() => {});
  }, { once: true });
  part.querySelector<HTMLAnchorElement>("[data-watch]")!.onclick = (e) => {
    e.preventDefault();
    film.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "nearest" });
    film.focus({ preventScroll: true });
    void film.play().catch(() => { /* the controls of the film are there */ });
  };
}
