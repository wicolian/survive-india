import { use, useEffect, useRef, type ReactNode } from "react";
import { useGame } from "./game/live";
import type { Screen } from "./game/store";
import { t, type Key } from "./i18n";
import { usePage, type Page } from "./pages";
import { KeySheet } from "./parts/OwnKey";
import { Call } from "./screens/Call";
import { End } from "./screens/End";
import { EarPage } from "./screens/EarPage";
import { Gentle } from "./screens/Gentle";
import { Hello } from "./screens/Hello";
import { Lend } from "./screens/Lend";
import { Manju } from "./screens/Manju";
import { NewSentence } from "./screens/NewSentence";
import { Say } from "./screens/Say";
import { Sign } from "./screens/Sign";
import { Sounds } from "./screens/Sounds";
import { Start } from "./screens/Start";
import { Street } from "./screens/Street";
import { Talk } from "./screens/Talk";
import { Stage } from "./stage/Stage";
import { WatchContext } from "./watch/context";
import { TomorrowTag } from "./watch/TomorrowParts";
import { WatchStart, WatchTag } from "./watch/WatchParts";

function Practice() {
  const { state } = useGame();
  return state.fresh && <NewSentence fresh={state.fresh} />;
}

const SCREENS: Record<Screen, () => ReactNode> = { start: Start, mic: Hello, lend: Lend, street: Street, receipt: End, practice: Practice };

const TITLE = document.title;
const TITLES = {
  ear: "page.ear", sounds: "page.sounds", sign: "page.sign", say: "page.say", talk: "page.talk", gentle: "gentle.group", manju: "manju.title", call: "more.call",
} as const satisfies Record<Exclude<Page, "play">, Key>;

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
      const { screen, fresh } = game.get();
      // From the new sentence, back is the end of the ride.
      if (screen === "receipt" && fresh?.open) {
        history.pushState({ ride: true }, "");
        return game.closeFresh();
      }
      // From the voice question, back is the word it came from.
      if (screen === "lend") {
        history.pushState({ ride: true }, "");
        game.leaveVoice();
      } else if (screen !== "start") game.home();
    };
    addEventListener("popstate", back);
    return () => removeEventListener("popstate", back);
  }, [game]);

  // The name of the page in the tab, in the history and in a shared link of the browser.
  useEffect(() => {
    document.title = page === "play" ? TITLE : `${t(TITLES[page])}: Survive India`;
  }, [page, state.ui]);

  // A screen reader starts at the top of each new screen.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) first.current = false;
    else main.current?.focus({ preventScroll: true });
  }, [screen, page]);

  const watching = use(WatchContext) !== null;
  const Now = watching && screen === "start" ? WatchStart : SCREENS[screen];
  return (
    <>
      <div hidden={page !== "play"} className="game">
        <Stage />
        <main ref={main} tabIndex={-1} className="play" data-screen={screen} data-watch={watching || undefined}>
          <WatchTag />
          <TomorrowTag />
          <Now key={screen} />
        </main>
      </div>
      {page === "ear" && <EarPage />}
      {page === "sounds" && <Sounds />}
      {page === "sign" && <Sign />}
      {page === "say" && <Say />}
      {page === "call" && <Call />}
      {page === "manju" && <Manju />}
      {page === "gentle" && <Gentle />}
      {page === "talk" && <Talk />}
      <KeySheet />
    </>
  );
}
