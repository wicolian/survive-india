import { createRef } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { createRecorder } from "../../audio/recorder";
import { GameContext, firstUi, openGame, openTransport } from "../../game/live";
import { loadUi, t } from "../../i18n";
import type { Tongue } from "../../phone/tongues";
import { Phone } from "../../screens/Manju";
import base from "../../styles/base.css?inline";
import play from "../../styles/play.css?inline";
import line from "../../styles/line.css?inline";
import { PAGE } from "./words";

const dialog = document.createElement("dialog");
dialog.className = "incoming-call";
// The game and the front page both style the same controls. Keep the game styles inside the call.
const host = document.createElement("div");
const inside = host.attachShadow({ mode: "open" });
dialog.append(host);
document.body.append(dialog);

const transport = openTransport();
export async function prepare() {
  const ui = PAGE === "hi" ? "hi-IN" : firstUi();
  const [net] = await Promise.all([transport, loadUi(ui, dialog)]);
  dialog.setAttribute("aria-label", t("manju.title"));
  return (tongue: Tongue) => {
    const game = openGame(net, ui, { recorder: createRecorder() });
    const root = createRoot(inside);
    const pickUp = createRef<() => void>();
    const close = () => dialog.close();
    dialog.onclose = () => {
      root.unmount();
      removeEventListener("pagehide", close);
      removeEventListener("popstate", close);
      if (history.state?.incoming) history.back();
    };
    addEventListener("pagehide", close);
    addEventListener("popstate", close);
    history.pushState({ incoming: true }, "");
    // Mount and answer in this tap, while iOS still lets us open the microphone.
    flushSync(() => root.render(
      <GameContext value={game}>
        <style>{base + play + line}</style>
        <Phone tongue={tongue} pickUp={pickUp} close={close} />
      </GameContext>,
    ));
    dialog.showModal();
    pickUp.current!();
  };
}
