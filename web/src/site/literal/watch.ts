// "Watch": the film beside the button starts with its sound. Without this script the link opens the film alone.
for (const part of document.querySelectorAll<HTMLElement>(".part:has([data-watch])")) {
  const film = part.querySelector("video")!;
  part.querySelector<HTMLAnchorElement>("[data-watch]")!.onclick = (e) => {
    e.preventDefault();
    film.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "nearest" });
    film.focus({ preventScroll: true });
    void film.play().catch(() => { /* the controls of the film are there */ });
  };
}
