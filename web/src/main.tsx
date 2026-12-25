import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { WatchContext } from "./watch/context";
import { firstUi, GameContext, openGame, openTransport } from "./game/live";
import { loadUi } from "./i18n";
import { stayOnPage } from "./parts/FilePick";
import "./styles/base.css";
import "./styles/play.css";
import "./styles/stage.css";
import "./styles/page.css";
import "./styles/gentle.css";

/** `?watch=1`: a ride that plays by itself, in English. */
const query = new URLSearchParams(location.search);
const watching = query.get("watch") === "1";
const ui = watching ? "en-IN" : firstUi();
const [net] = await Promise.all([openTransport(), loadUi(ui)]);
const { game, watch } = watching ? (await import("./watch")).openWatch(net) : { game: openGame(net, ui), watch: null };
if (!watching && import.meta.env.VITE_TRANSPORT !== "mock") void import("./game/account").then((a) => a.writeDiary(game));
void game.loadScenes().then(() => {
  // Canned street only: `?ride` opens the ride at once, to look at one state.
  if (import.meta.env.VITE_TRANSPORT === "mock" && query.has("ride")) game.board();
  // `&go=1`: it starts at once. Outside a frame it waits for a tap, because a browser gives no sound before one.
  if (watch && query.get("go") === "1" && (window.parent !== window || navigator.userActivation?.hasBeenActive)) watch.play();
});

stayOnPage();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <GameContext value={game}>
      <WatchContext value={watch}>
        <App />
      </WatchContext>
    </GameContext>
  </StrictMode>,
);
