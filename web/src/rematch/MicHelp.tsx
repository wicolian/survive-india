import type { MicProblem } from "../audio/recorder";
import { Copy } from "./Copy";
import { Frame } from "./Frame";

/** The microphone is closed. Most friends open the link inside a chat app, where that is common. */
export function MicHelp({ problem, link, onAgain }: { problem: MicProblem; link: string; onAgain: () => void }) {
  if (problem === "micbusy") {
    return (
      <Frame title="The microphone did not open" action={<button type="button" className="btn main wide" onClick={onAgain}>Try again</button>}>
        <p>Are you in a call, or does another app record? End that first. If not, close this page, open the link again, and tap once more.</p>
      </Frame>
    );
  }
  return (
    <Frame
      title="We cannot open the microphone"
      action={<><Copy link={link} className="btn main wide">Copy link</Copy><button type="button" className="btn wide" onClick={onAgain}>Try again here</button></>}
    >
      <p>Did you open this page inside WhatsApp or another app? Then open it in your browser:</p>
      <ol className="rm-steps">
        <li><span>1</span>Tap "Copy link".</li>
        <li><span>2</span>Open Safari on an iPhone, or Chrome on Android.</li>
        <li><span>3</span>Paste the link, and allow the microphone.</li>
      </ol>
      <p className="quiet">Are you in Safari or Chrome now? Then allow the microphone for this site in the settings of the browser, and try again.</p>
    </Frame>
  );
}
