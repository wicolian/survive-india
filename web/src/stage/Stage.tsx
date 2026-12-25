import { useEffect, useRef, useState } from "react";
import { closeStreet, openStreet, street } from "./street";
import { Still } from "./Still";

export function Stage() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [live, setLive] = useState(false);

  useEffect(() => {
    let gone = false;
    // The words come first. The 3D street loads when the page is quiet.
    const open = () => {
      if (!gone && canvas.current) void openStreet(canvas.current).then((ok) => !gone && setLive(ok));
    };
    const idle = "requestIdleCallback" in window ? window.requestIdleCallback : null; // Safari has none
    const timer = idle ? idle(open, { timeout: 2500 }) : window.setTimeout(open, 600);
    const seen = () => (document.hidden ? street.pause() : street.resume());
    document.addEventListener("visibilitychange", seen);
    return () => {
      gone = true;
      if (idle) window.cancelIdleCallback(timer);
      else clearTimeout(timer);
      document.removeEventListener("visibilitychange", seen);
      closeStreet();
    };
  }, []);

  return (
    <div className="stage" data-live={live} aria-hidden="true">
      <Still />
      <canvas ref={canvas} />
    </div>
  );
}
