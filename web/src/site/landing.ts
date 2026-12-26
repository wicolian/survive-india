import "./literal/hero";
import "./literal/game";
import { openSound, play } from "./literal/voice";

const hear = document.querySelector<HTMLElement>("[data-own-line]")!;
hear.onclick = async () => {
  openSound();
  hear.dataset.on = "";
  await play("/site/own-line.mp3").catch(() => false);
  delete hear.dataset.on;
};
