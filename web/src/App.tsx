import { useEffect, useRef, type ReactNode } from "react";
import { useGame } from "./game/live";
import type { Screen } from "./game/store";
import { usePage } from "./pages";
import { End } from "./screens/End";
import { EarPage } from "./screens/EarPage";
import { Hello } from "./screens/Hello";
import { Lend } from "./screens/Lend";
import { Sign } from "./screens/Sign";
import { Sounds } from "./screens/Sounds";
import { Start } from "./screens/Start";
import { Street } from "./screens/Street";
import { Stage } from "./stage/Stage";

const SCREENS: Record<Screen, () => ReactNode> = { start: Start, mic: Hello, lend: Lend, street: Street, receipt: End };

export function App() {
  const { game, state } = useGame();
  const page = usePage();
  const { screen } = state;
  const playing = screen !== "start";
  const main = useRef<HTMLElement>(null);

  // The back gesture leaves the ride, not the app.
  useEffect(() => {
    if (playing && !history.state?.ride) history.pushState({ ride: true }, "");
  }, [playing]);
  useEffect(() => {
    const back = () => {
      if (history.state) return;
      const { screen } = game.get();
      // From the voice question, back is the word it came from.
      if (screen === "lend") {
        history.pushState({ ride: true }, "");
        game.leaveVoice();
      } else if (screen !== "start") game.home();
    };
    addEventListener("popstate", back);
    return () => removeEventListener("popstate", back);
  }, [game]);

  // A screen reader starts at the top of each new screen.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) first.current = false;
    else main.current?.focus({ preventScroll: true });
  }, [screen, page]);

  const Now = SCREENS[screen];
  return (
    <>
      <div hidden={page !== "play"} className="game">
        <Stage />
        <main ref={main} tabIndex={-1} className="play" data-screen={screen}>
          <Now key={screen} />
        </main>
      </div>
      {page === "ear" && <EarPage />}
      {page === "sounds" && <Sounds />}
      {page === "sign" && <Sign />}
    </>
  );
}
