import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { firstUi, GameContext, openGame, openTransport } from "./game/live";
import { loadUi } from "./i18n";
import "./styles/base.css";
import "./styles/play.css";
import "./styles/page.css";

const ui = firstUi();
const [net] = await Promise.all([openTransport(), loadUi(ui)]);
const game = openGame(net, ui);
void game.loadScenes().then(() => {
  // Canned street only: `?ride` opens the ride at once, to look at one state.
  if (import.meta.env.VITE_TRANSPORT === "mock" && new URLSearchParams(location.search).has("ride")) game.board();
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <GameContext value={game}>
      <App />
    </GameContext>
  </StrictMode>,
);
