import { useEffect, type ReactNode } from "react";
import { googleEntry, saveEntry } from "../parts/calendar";
import { Icon } from "../parts/Icon";
import { ask, linkOf, type State } from "./api";
import { Copy } from "./Copy";
import { Frame } from "./Frame";

const TITLE = "2 minutes: say three Kannada sentences";

/** Today is over. The reminder is for the same time tomorrow. The file has the private link in it. The Google link does
 * not: Google would get the key to the recordings in an address. This browser knows the friend without it. */
export function Later({ state, secret, onState, foot }: { state: State; secret: string; onState: (s: State) => void; foot: ReactNode }) {
  const link = linkOf(`/rematch/#me=${secret}`);
  const opens = new Date(state.opensAt!);
  const from = new Date(Math.max(Date.now() + 86_400_000, state.opensAt!));

  // A page that stays open in a tab finds out by itself that the next day is here.
  useEffect(() => {
    const look = () => document.visibilityState === "visible" && void ask<State>(secret, "GET", "me").then(onState, () => {});
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, []);

  const entry = { title: TITLE, from, minutes: 5 };
  const google = googleEntry({ ...entry, details: `Open ${linkOf("/rematch/")} on the same phone, in the same browser. In another browser, use the private link that you copied.` });
  const file = () => saveEntry({ ...entry, details: `Open your private link: ${link}`, url: link }, "kannada-tomorrow.ics");

  return (
    <Frame
      title="Thank you. See you tomorrow!" foot={foot}
      action={
        <>
          <a className="btn main wide" href={google} target="_blank" rel="noopener"><Icon name="on" size={20} />Add to Google Calendar</a>
          <button type="button" className="btn wide" onClick={file}><Icon name="file" size={20} />Apple or another calendar</button>
          <Copy link={link}>Copy my private link</Copy>
        </>
      }
    >
      <p>Today is done: 6 recordings are safe. Tomorrow has 3 new sentences and takes <b>2 minutes</b>. That is the part that counts most.</p>
      <p>It opens on <b>{opens.toLocaleString("en-IN", { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" })}</b>. Please do not practise until then, and do not play the game.</p>
      <p className="quiet">This browser remembers you: open the same link here again. For another browser, copy your private link. The calendar file has it too, and the Google entry does not. It opens your recordings, so keep it to yourself.</p>
    </Frame>
  );
}
