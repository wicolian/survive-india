// "Watch the call": the film beside it starts with its sound. Without this script the link opens the film alone.
const film = document.querySelector<HTMLVideoElement>(".call video")!;
document.querySelector<HTMLAnchorElement>(".call [data-watch]")!.onclick = (e) => {
  e.preventDefault();
  film.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "nearest" });
  film.focus({ preventScroll: true });
  void film.play().catch(() => { /* the controls of the film are there */ });
};
