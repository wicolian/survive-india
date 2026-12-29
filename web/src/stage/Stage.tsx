import { useEffect, useRef, useState } from "react";
import { useGame } from "../game/live";
import { useSong } from "../game/song";
import { pictureOf } from "../street/filmed";
import { closeStreet, openStreet, street } from "./street";
import { Still } from "./Still";

export function Stage() {
  const { state } = useGame();
  const canvas = useRef<HTMLCanvasElement>(null);
  // While the films load, his picture stands here. Only a confirmed fallback gets the drawn street.
  const [live, setLive] = useState<boolean | null>(null);

  useEffect(() => {
    let gone = false;
    // The words come first. The street loads when the page is quiet.
    const open = () => {
      if (!gone && canvas.current) void openStreet(canvas.current).then((ok) => !gone && setLive(ok));
    };
    const idle = "requestIdleCallback" in window ? window.requestIdleCallback : null; // Safari has none
    const timer = idle ? idle(open, { timeout: 2500 }) : window.setTimeout(open, 600);
    const seen = () => (document.hidden ? street.pause() : street.resume());
    document.addEventListener("visibilitychange", seen);
    // A phone that cannot paint the films gives the street back, and the drawn one returns.
    const el = canvas.current;
    const given = () => street.off() && setLive(false);
    el?.addEventListener("street:quality", given);
    return () => {
      gone = true;
      if (idle) window.cancelIdleCallback(timer);
      else clearTimeout(timer);
      document.removeEventListener("visibilitychange", seen);
      el?.removeEventListener("street:quality", given);
      closeStreet();
    };
  }, []);

  // The new sentence after the ride has a sheet of its own.
  const step = !!state.fresh?.open;
  const singing = useSong().song !== null;
  // The street keeps the whole screen until the bill has come up over it.
  const [tall, setTall] = useState(false);
  useEffect(() => {
    if (singing) return setTall(true);
    const timer = setTimeout(() => setTall(false), 520);
    return () => clearTimeout(timer);
  }, [singing]);

  // The camera keeps the driver in the part that the sheet leaves free.
  useEffect(() => {
    if (singing) street.frame({ bottom: 0.2, right: 0 }); // no sheet: the words of the song stand at the bottom
    const sheet = document.querySelector(".sheet");
    if (!sheet) return;
    let last = "";
    const look = () => {
      const pic = canvas.current?.getBoundingClientRect();
      const s = sheet.getBoundingClientRect();
      if (!pic?.height || !s.height) return;
      const beside = s.width < pic.width * 0.7;
      const cover = beside
        ? { bottom: 0, right: Math.max(0, (pic.right - s.left) / pic.width) }
        : { bottom: Math.max(0, (pic.bottom - s.top) / pic.height), right: 0 };
      const key = `${cover.bottom.toFixed(1)} ${cover.right.toFixed(1)}`;
      if (key !== last) street.frame(cover);
      last = key;
    };
    const watch = new ResizeObserver(look);
    watch.observe(sheet);
    return () => watch.disconnect();
  }, [state.screen, step, singing, tall]);

  // The still picture ends its road where the words begin, on every phone and in every language.
  const picture = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const sheet = document.querySelector<HTMLElement>(".sheet");
    if (!sheet) return;
    const look = () => {
      const words = document.querySelector<HTMLElement>(".caption button") ?? sheet;
      picture.current?.style.setProperty("--road-end", `${Math.round(words.getBoundingClientRect().top + scrollY)}px`);
    };
    look();
    const watch = new ResizeObserver(look);
    watch.observe(sheet);
    return () => watch.disconnect();
  }, [state.screen, step, state.mode, state.saying, singing]);

  const { scene } = state;
  const day = state.screen === "street" || state.screen === "receipt" ? state.turn?.day : undefined;
  useEffect(() => street.look(day ?? "dusk"), [day]);
  const shown = live === true && street.has(scene?.city);
  useEffect(() => (shown ? street.resume() : street.pause()), [shown]);

  return (
    <div ref={picture} className="stage" data-live={shown}
      data-near={state.screen !== "start" || undefined}
      data-prop={(!shown && state.prop) || undefined}
      data-song={singing || tall || undefined}
      data-win={(state.screen === "receipt" && state.turn?.stage === "won") || undefined}
      aria-hidden="true"
    >
      {live === false || !scene
        ? <Still city={scene?.city} scene={scene?.id} day={live === false ? day : undefined} thing={shown ? null : state.prop} />
        : <img src={pictureOf(scene.id)} width={540} height={960} alt="" />}
      <canvas ref={canvas} />
      {!shown && day === "rain" && <div className="rain" />}
    </div>
  );
}
