/** On a page with more than one film or ride, the last one that starts is the only one that plays. The ride of the game stands in a
 *  frame, so the page and the ride tell each other. */
const STARTED = "survive-india: started", HOLD = "survive-india: hold";

/** For the page. `ride` gives the frame of the ride, when it is there. Call the answer when the ride is about to start. */
export function onePlayer(ride: () => HTMLIFrameElement | null): () => void {
  const only = (one: EventTarget | null) => {
    for (const film of document.querySelectorAll<HTMLMediaElement>("video, audio")) if (film !== one) film.pause();
    const frame = ride();
    if (frame !== one) frame?.contentWindow?.postMessage(HOLD, location.origin);
  };
  // "play" does not bubble, so the page takes it on the way down.
  document.addEventListener("play", (e) => only(e.target), true);
  addEventListener("message", (e) => {
    const frame = ride();
    if (e.origin === location.origin && e.data === STARTED && frame && e.source === frame.contentWindow) only(frame);
  });
  return () => only(ride());
}

/** For the ride. */
const framed = () => typeof window !== "undefined" && window.parent !== window;
export const tellPage = () => { if (framed()) window.parent.postMessage(STARTED, location.origin); };
/** Another film started on the page. */
export function whenHeld(hold: () => void): () => void {
  if (!framed()) return () => {};
  const hear = (e: MessageEvent) => { if (e.origin === location.origin && e.source === window.parent && e.data === HOLD) hold(); };
  addEventListener("message", hear);
  return () => removeEventListener("message", hear);
}
