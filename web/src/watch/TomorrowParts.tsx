import { use } from "react";
import { WatchButton } from "./WatchParts";
import { TomorrowContext } from "./context";

/** On every screen of the demo. */
export function TomorrowTag() {
  if (!use(TomorrowContext)) return null;
  return <p className="tomorrow-tag">Demo of the next day. Saved recordings and answers. No progress is saved.</p>;
}

export function TomorrowEnd() {
  return (
    <div className="dock stack">
      {/* `_top`: this page can sit in a frame. */}
      <a className="btn main wide" href="/play/" target="_top">
        Try a real ride
      </a>
      <WatchButton className="link" label="Watch the recorded ride" />
    </div>
  );
}
