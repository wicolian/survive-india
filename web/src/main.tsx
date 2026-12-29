import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { createSpeaker } from "./audio/speaker";
import { StartWatch, TomorrowContext, WatchContext, type Watch } from "./watch/context";
import type { Game } from "./game/store";
import { firstUi, GameContext, openGame, openTransport } from "./game/live";
import { loadUi } from "./i18n";
import { askForKey } from "./own-key";
import { street } from "./stage/street";
import { Broken } from "./parts/Broken";
import { stayOnPage } from "./parts/FilePick";
import { talkLink } from "./talk/link";
import { takes } from "./takes";
import "./styles/base.css";
import "./styles/play.css";
import "./styles/stage.css";
import "./styles/page.css";
import "./styles/gentle.css";
import "./styles/line.css";
import "./styles/talk.css";
import "./screens/result.css";
import "./screens/song.css";

/** `?watch=1`: a ride that plays by itself, in English. `?watch=tomorrow`: the next day of a missed word, from saved sounds. */
const query = new URLSearchParams(location.search);
const demoOf = (search: string) => { const w = new URLSearchParams(search).get("watch"); return w === "1" || w === "tomorrow" ? w : null; };
/** What this page shows now: a recorded ride, or null for the live game. */
let showing = demoOf(location.search);
const nextDay = showing === "tomorrow";
const watching = showing !== null;
const linked = location.hash.startsWith("#talk/") && !watching ? talkLink(location.hash.slice("#talk/".length)) : null;
const ui = watching ? "en-IN" : linked?.ui ?? firstUi();
const [net] = await Promise.all([openTransport(), loadUi(ui)]);
// A recorded ride is not the voice of the player, so it never gets to the recordings.
const { game, watch, word } = nextDay
  ? { ...(await import("./watch/tomorrow")).openTomorrow(net), watch: null }
  : watching
    ? { ...(await import("./watch")).openWatch(net), word: null }
    : { game: openGame(net, ui, { takes }), watch: null, word: null };
if (!watching) void takes.tidy();
if (!watching && import.meta.env.VITE_TRANSPORT !== "mock") void import("./game/account").then((a) => a.writeDiary(game));
// The dare on the front page ("below ₹200?"): straight to the street of that city. The link counts once, and "back" is the front page.
const comes = !watching && query.has("ride") && import.meta.env.VITE_TRANSPORT !== "mock";
const story = !watching && query.has("ride") ? query.get("story") : null;
if (comes) {
  query.delete("ride");
  query.delete("story");
  history.replaceState({ ride: true }, "", location.pathname + (query.size ? `?${query}` : ""));
}
const scenes = game.loadScenes().then(() => {
  // Street Stories hands off to the normal voice engine with the same local character.
  const requested = story && game.get().scenes?.find((s) => s.id === story);
  if (requested && !game.get().left && !game.get().trouble) game.pick(requested);
  if (comes) game.comeIn();
  // The account link holds only the word key. The server checks that it is still open for this player.
  if (!watching && location.hash.startsWith("#practise/") && game.get().screen === "start" && !game.get().trouble) {
    const key = new URLSearchParams(location.hash.slice("#practise/".length));
    const [lang, meant, heard] = [key.get("lang"), key.get("meant"), key.get("heard")];
    history.replaceState(null, "", location.pathname);
    if (lang && meant && heard && game.get().scenes?.some((s) => s.lang === lang)) {
      // A normal link from My progress already has the account page as its back step.
      if (document.referrer.startsWith(location.origin + "/account/")) history.replaceState({ ride: true }, "");
      void game.practise({ lang: lang as typeof ui, meant, heard });
    }
  }
  // Canned street only: `?ride` opens the ride at once, to look at one state.
  if (import.meta.env.VITE_TRANSPORT === "mock" && query.has("ride")) game.board();
  // The demo and links marked go=1 already have a start button.
  if (watch && query.get("go") === "1") watch.play();
});

// The other pages have a link to this question. The link never holds a key.
if (query.has("key")) {
  askForKey();
  history.replaceState(history.state, "", location.pathname + location.hash);
}

stayOnPage();

const root = createRoot(document.getElementById("root")!);
function show(shown: Game, watch: Watch | null) {
  root.render(
    <StrictMode>
      <GameContext value={shown}>
        <StartWatch value={startWatch}>
          <WatchContext value={watch}>
            <TomorrowContext value={shown === game ? word : null}>
              <Broken>
                <App />
              </Broken>
            </TomorrowContext>
          </WatchContext>
        </StartWatch>
      </GameContext>
    </StrictMode>,
  );
}

// Back and forward change the address, and the page follows it. The way back out of `startWatch` needs no reload.
let leaveWatch: (() => Promise<void>) | null = null;
addEventListener("popstate", () => {
  const asked = demoOf(location.search);
  if (asked === showing) return;
  if (asked !== null || !leaveWatch) return location.reload();
  void leaveWatch();
  leaveWatch = null;
});

// Unlock in the tap, before loading the tape. The live game's diary never sees these turns.
async function startWatch() {
  const audio = new Audio();
  const voice = createSpeaker(undefined, audio);
  voice.unlock();
  const { openWatch } = await import("./watch");
  const oldUi = game.get().ui;
  game.home();
  const recorded = openWatch(net, audio, voice);
  await Promise.all([loadUi("en-IN"), recorded.game.loadScenes()]);
  if (history.state?.ride) history.replaceState({ ride: true }, "", "?watch=1");
  else history.pushState({ ride: true }, "", "?watch=1");
  showing = "1";
  leaveWatch = async () => {
    showing = null;
    recorded.game.home();
    await loadUi(oldUi);
    show(game, null);
    const scene = game.get().scene;
    if (scene) street.setScene(scene.id);
  };
  show(recorded.game, recorded.watch);
  recorded.watch.play();
}
// The picture of the page stays until the street is known. Then the start page does not flash before a ride.
if (comes) await scenes;
show(game, watch);
