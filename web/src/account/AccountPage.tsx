import { useEffect, useState } from "react";
import { httpTransport } from "../net/http";
import { t } from "../i18n";
import { Village } from "../parts/Village";
import scenes from "virtual:site-scenes";
import { cityName, cityOwnName } from "../parts/Board";
import { account, type Me, type PasskeyInfo, type Progress, type SlipWord } from "./api";
import { takes } from "../takes";
import type { Mine as Voice } from "../takes/takes";
import { dueLines, lines, resting } from "../talk/lines";
import { Dialog } from "./Dialog";
import { Door } from "./Door";
import { KeysStay, useLiveKeys, type LiveKeys } from "./KeysStay";
import { Note } from "./Note";
import { useMe, useTask } from "./use";
import { VoiceHere, VoicePair } from "./Voice";
import { htmlLangOf, languageName, many, onDay, trouble, type Trouble } from "./words";

type Player = Exclude<Me, { who: "nobody" }>;
type Account = Extract<Me, { who: "account" }>;
interface Mine {
  progress: Progress;
  slips: SlipWord[];
}

export function AccountPage() {
  const { me, setMe, lost, ask } = useMe();
  const [mine, setMine] = useState<Mine | null>(null);
  /** Null: this browser keeps no recordings. */
  const [voice, setVoice] = useState<Voice | null>(null);
  const hear = () => takes.mine().then(setVoice);
  const [failed, setFailed] = useState<Trouble | null>(null);
  const [news, setNews] = useState<string | null>(null);

  const here = me && me.who !== "nobody" ? me : null;
  const load = () => {
    setFailed(null);
    void hear();
    Promise.all([account.progress(), account.slips({ limit: 500 })]).then(
      ([progress, slips]) => setMine({ progress, slips }),
      (e) => setFailed(trouble(e, "load")),
    );
  };
  useEffect(() => {
    if (here) load();
    else {
      setMine(null);
      setVoice(null);
      if (me) void takes.tidy();
    }
    const back = (event: PageTransitionEvent) => { if (event.persisted) ask(); };
    window.addEventListener("pageshow", back);
    return () => window.removeEventListener("pageshow", back);
  }, [here, ask]);

  const keys = useLiveKeys(here?.who === "account");
  /** The lines are in this browser, so they are here with no sign-in and with no answer of the server. */
  const said = lines().length > 0;

  const leave = (next: Me, said: string) => {
    setMe(next);
    setNews(said);
    scrollTo({ top: 0 });
  };

  const wrong = lost ?? failed;
  if (wrong)
    return (
      <Shell title="My progress">
        <p className="lead">{wrong.text}</p>
        <div className="acts">
          <button type="button" className="btn main" onClick={lost ? ask : load}>
            Try again
          </button>
          <a className="btn" href="/play/">
            Play now
          </a>
        </div>
        <Lines />
      </Shell>
    );
  if (!me || (here && !mine)) return <Waiting />;

  if (!here || !mine || (here.who === "guest" && mine.progress.plays === 0 && !mine.slips.length))
    return (
      <Shell title="My progress" news={news}>
        {said ? (
          <>
            <p className="lead">Your lines are here. You have not finished a ride yet.</p>
            <Lines />
            <section className="mine-part">
              <h2>Your rides</h2>
              <p>Finish one ride and it shows here, with the words to practise. You can play without an account.</p>
              <div className="acts">
                <a className="btn" href="/play/">
                  Play now
                </a>
              </div>
            </section>
          </>
        ) : (
          <>
            <p className="lead">Finish one ride and it shows here, with the words to practise. You can play without an account.</p>
            <div className="acts">
              <a className="btn main" href="/play/">
                Play now
              </a>
            </div>
          </>
        )}
        <Listening />
        <section className="mine-part">
          <h2>I played on another device</h2>
          <p>Sign in with the same Face ID or screen lock, and your rides come here.</p>
          <SignIn
            onIn={(m) => {
              setNews(null);
              setMe(m);
            }}
          />
        </section>
      </Shell>
    );

  const forget = async (word: SlipWord) => {
    const slips = await account.forgetSlip(word);
    await takes.remove(word);
    void hear();
    setMine((m) => m && { ...m, slips });
  };

  const onlyLines = said && mine.progress.plays === 0;
  return (
    <Shell title={onlyLines ? "My progress" : summary(mine.progress)} name={onlyLines ? undefined : "My progress"} news={news}>
      <p className="lead">{onlyLines ? `Your lines${mine.slips.length ? " and the words that you kept" : ""} are below.` : row(mine.progress)}</p>
      <Lines />
      {here.who === "guest" && (
        <section className="mine-save" aria-label="Save my progress">
          <h2>Only this browser can open these rides</h2>
          <p>Your progress stays on our server until 30 days after your last visit. Save your progress with Face ID or your screen lock, and it stays. No email, no password.</p>
          <Door
            first="save"
            save="Save my progress"
            onIn={(m, how) => {
              setMe(m);
              setNews(how === "save" ? "Saved. Your rides are in your account now." : "Signed in. The rides of this device are in your account now.");
            }}
          />
        </section>
      )}
      <Words slips={mine.slips} voice={voice} forget={forget} />
      <Rides progress={mine.progress} />
      <Listening />
      {voice && <VoiceHere voice={voice} look={hear} />}
      {here.who === "account" && <WaysIn me={here} keys={keys} setMe={setMe} say={setNews} />}
      <MyData me={here} mine={mine} keys={keys} leave={leave} />
    </Shell>
  );
}

/** What the player wants to be able to say, from their own talks. Nothing here for somebody who has no lines. */
function Lines() {
  const all = lines();
  if (!all.length) return null;
  const due = dueLines().length;
  // A line with no meaning is always on the screen, so nobody said it without looking.
  const known = all.filter((l) => l.right > 0 && l.meaning && l.meaning !== l.text).length;
  return (
    <section className="mine-part">
      <h2>My lines</h2>
      <p>
        You said {known} of {many(all.length, "line")} without looking. They stay on this device.
      </p>
      {due > 0 ? (
        <div className="acts">
          <a className="btn main" href="/play/#talk/lines">
            {due === 1 ? "1 line to say again" : `${due} lines to say again`}
          </a>
        </div>
      ) : (
        <p>{all.every(resting) ? "You said each one right on three days. They can rest." : "Say them again tomorrow."}</p>
      )}
    </section>
  );
}

function Listening() {
  return (
    <section className="mine-part">
      <h2>Try a Kannada listening exercise</h2>
      <p>Recorded rides never count as your rides. This free check stays on this device.</p>
      <div className="acts"><Village /></div>
    </section>
  );
}

function Shell({ title, name, news, children }: { title: string; name?: string; news?: string | null; children: React.ReactNode }) {
  return (
    <>
      <p className="mine-news" role="status">
        {news}
      </p>
      <h1>
        {name && <span className="sr">{name}: </span>}
        {title}
      </h1>
      {children}
    </>
  );
}

function Waiting() {
  return (
    <div className="mine-wait" role="status">
      <h1>My progress</h1>
      <p className="lead">Getting your rides.</p>
      <span className="blank" />
      <span className="blank" />
      <span className="blank" />
    </div>
  );
}

function SignIn({ onIn }: { onIn: (me: Account) => void }) {
  const { busy, wrong, run } = useTask();
  return (
    <div className="keep-door">
      <div className="keep-acts">
        <button type="button" className="btn" aria-disabled={busy !== null} onClick={() => run("in", "signIn", async () => onIn(await account.signIn()))}>
          Sign in
        </button>
      </div>
      <Note wrong={wrong}>{busy ? "Your device asks you now. Use Face ID, your finger or your screen lock." : null}</Note>
    </div>
  );
}

const summary = (p: Progress) =>
  p.plays === 0 ? "No ride finished yet" : p.wins === 0 ? `${many(p.plays, "ride")}, none won yet` : p.wins === p.plays ? `${many(p.plays, "ride")}, ${p.plays === 1 ? "and you won it" : "all won"}` : `${many(p.plays, "ride")}, ${p.wins} won`;

function row({ streak, plays }: Progress): string {
  if (!plays) return "The words that you kept are below.";
  if (streak.today) return streak.days > 1 ? `You played ${streak.days} days in a row.` : "You played today. Come back tomorrow and it is two days in a row.";
  return streak.days > 0 ? `You played ${many(streak.days, "day")} in a row. Play today to make it ${streak.days + 1}.` : "Play a ride today to start a new row of days.";
}

const FIRST = 6;

function Words({ slips, voice, forget }: { slips: SlipWord[]; voice: Voice | null; forget: (w: SlipWord) => Promise<void> }) {
  const [all, setAll] = useState(false);
  const { busy, wrong, run } = useTask();
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    const check = () => void httpTransport().open().then((room) => setAvailable(room.open), () => setAvailable(false));
    check();
    window.addEventListener("pageshow", check);
    return () => window.removeEventListener("pageshow", check);
  }, []);
  const open = slips.filter((s) => s.right < 3);
  const done = slips.filter((s) => s.right >= 3);
  const shown = all ? slips : slips.slice(0, FIRST);
  return (
    <section className="mine-part">
      <h2>{open.length ? `${many(open.length, "word")} to practise` : "Words to practise"}</h2>
      {!slips.length && <p>None yet. When the street hears another word than the one you wanted, you can keep it here.</p>}
      {slips.length > 0 && !open.length && <p>You said {done.length === 1 ? "it" : "all of them"} right three times. Well done.</p>}
      <ul className="mine-words">
        {shown.map((s) => (
          <li key={`${s.lang} ${s.meant} ${s.heard}`} data-done={s.right >= 3 || undefined}>
            <div className="mine-pair">
              <Tile word={s.meant} roman={s.meantRoman} meaning={s.meantMeaning} lang={s.lang} label="You meant" />
              <Tile word={s.heard} roman={s.heardRoman} meaning={s.heardMeaning} lang={s.lang} label="The street heard" heard />
            </div>
            <p>
              {languageName(s.lang)}. {s.right >= 3 ? "Said right three times." : `Wrong ${s.count === 1 ? "once" : many(s.count, "time")}${s.right ? `, then right ${s.right === 1 ? "once" : "twice"}` : ""}, last ${onDay(s.lastAt)}.`}
            </p>
            <div className="mine-do">
              {available && <a className="btn small" href={s.right < 3 && s.days !== undefined
                ? `/play/#practise/${new URLSearchParams({ lang: s.lang, meant: s.meant, heard: s.heard })}`
                : `/play/?${new URLSearchParams({ lang: s.lang, say: s.meant })}#ear`}>
                {t("practice.action")}<span className="sr"> {s.meantRoman ?? s.meant}</span>
              </a>}
              <button type="button" className="link" disabled={busy !== null} onClick={() => run(s.meant, "load", () => forget(s))}>
                Forget<span className="sr"> {s.meantRoman ?? s.meant}</span>
              </button>
            </div>
            <VoicePair kept={voice?.words.find((w) => w.lang === s.lang && w.meant === s.meant)} />
          </li>
        ))}
      </ul>
      <Note wrong={wrong} />
      {slips.length > FIRST && !all && (
        <button type="button" className="btn" onClick={() => setAll(true)}>
          Show all {slips.length} words
        </button>
      )}
    </section>
  );
}

function Tile({ word, roman, meaning, lang, label, heard }: { word: string; roman?: string; meaning?: string; lang: string; label: string; heard?: boolean }) {
  return (
    <div className="mine-tile" data-heard={heard || undefined}>
      <span>{label}</span>
      <div>
        <b lang={htmlLangOf(lang)}>{word}</b>
        {roman && <i>{roman}</i>}
        {meaning && <em>{meaning}</em>}
      </div>
    </div>
  );
}

function Rides({ progress }: { progress: Progress }) {
  if (!progress.scenes.length) return null;
  return (
    <section className="mine-part">
      <h2>Your rides</h2>
      <ul className="mine-rides">
        {progress.scenes.map((s) => {
          const scene = scenes[s.scene];
          return (
            <li key={s.scene}>
              <span className="mine-board">
                <b>{cityOwnName(s.city) ?? cityName(s.city)}</b>
                <i>{cityName(s.city)}</i>
              </span>
              <div>
                <h3>{scene?.title ?? cityName(s.city)}</h3>
                <p>
                  {many(s.plays, "ride")}, {s.wins ? `${s.wins} won` : "none won yet"}. Last {onDay(s.lastAt)}.
                </p>
              </div>
              {s.bestPaid !== null && (
                <p className="mine-price" data-fair={(scene && s.bestPaid <= scene.fair) || undefined}>
                  <span>Best price</span>
                  <b>₹{s.bestPaid}</b>
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function WaysIn({ me, keys, setMe, say }: { me: Account; keys: LiveKeys; setMe: (m: Me) => void; say: (t: string) => void }) {
  const { busy, wrong, run, clear } = useTask();
  const [going, setGoing] = useState<PasskeyInfo | null>(null);
  const alone = me.passkeys.length === 1 && !me.passkeys[0]!.synced;
  const add = () =>
    run("add", "save", async () => {
      setMe(await account.proved(() => account.save()));
      say("Added. You have another way to sign in.");
    });
  return (
    <section className="mine-part">
      <h2>How you sign in</h2>
      <p>
        {alone
          ? "Only one device can open your account. If you lose it, we cannot bring the account back. Add a second way in, for example a security key or another phone."
          : "Each of these opens your account."}
      </p>
      <ul className="mine-list">
        {me.passkeys.map((p) => (
          <li key={p.id}>
            <div>
              <h3>Added {onDay(p.addedAt)}</h3>
              <p>
                {p.synced ? "On all devices that share your passwords." : "On one device only."} Last used {onDay(p.usedAt)}.
              </p>
            </div>
            {me.passkeys.length > 1 && (
              <button type="button" className="link" onClick={() => { clear(); void keys.look(); setGoing(p); }}>
                Remove<span className="sr"> the one added {onDay(p.addedAt)}</span>
              </button>
            )}
          </li>
        ))}
      </ul>
      <div className="keep-acts">
        <button type="button" className={alone ? "btn main" : "btn"} aria-disabled={busy !== null} onClick={add}>
          Add a way to sign in
        </button>
      </div>
      {!going && <Note wrong={wrong}>{busy ? "Your device asks you now. It can ask twice: once to check that it is you, and once to add." : null}</Note>}
      {going && (
        <Dialog title="Remove this way to sign in?" onClose={() => setGoing(null)} locked={busy !== null}>
          <p>It stops at once, and all your other devices are signed out. Your rides and words stay. Your device can ask for your face, finger or screen lock first.</p>
          <KeysStay keys={keys} busy={busy !== null} run={run} />
          <Note wrong={wrong} />
          <div className="keep-acts wide">
            <button
              type="button"
              className="btn danger"
              aria-disabled={busy !== null}
              onClick={async () => {
                const ok = await run("remove", "remove", async () => setMe(await account.proved(() => account.removePasskey(going.id))));
                if (ok) {
                  setGoing(null);
                  say("Removed. Your other devices are signed out.");
                }
              }}
            >
              Remove it
            </button>
            <button type="button" className="btn" disabled={busy !== null} onClick={() => setGoing(null)}>
              Keep it
            </button>
          </div>
        </Dialog>
      )}
    </section>
  );
}

function saveFile(name: string, data: unknown) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

function MyData({ me, mine, keys, leave }: { me: Player; mine: Mine; keys: LiveKeys; leave: (next: Me, said: string) => void }) {
  const out = useTask();
  const del = useTask();
  const [sure, setSure] = useState(false);
  const [everywhere, setEverywhere] = useState(false);
  const guest = me.who === "guest";
  const things = [many(mine.progress.plays, "ride"), many(mine.slips.length, "word")].join(" and ");

  const outOfAll = () =>
    out.run("all", "load", async () => {
      const next = await account.signOut({ everywhere: true });
      setEverywhere(false);
      leave(next, "You are signed out on all your devices. Your account is safe.");
    });

  return (
    <section className="mine-part">
      <h2>My data</h2>
      <p>
        We keep your rides and your words as text. We never store your voice. A try that you keep is only on this device. <a className="text-link" href="/privacy/">What we keep</a>
      </p>
      <div className="keep-acts">
        <button
          type="button"
          className="btn"
          aria-disabled={out.busy !== null}
          onClick={() => out.run("file", "export", async () => saveFile("survive-india-my-data.json", await account.proved(() => account.exportData())))}
        >
          Download my data
        </button>
        {!guest && (
          <button type="button" className="btn" aria-disabled={out.busy !== null} onClick={() => out.run("out", "load", async () => leave(await account.signOut(), "You are signed out. Your account is safe."))}>
            Sign out
          </button>
        )}
        {!guest && (
          <button
            type="button"
            className="btn"
            aria-disabled={out.busy !== null}
            onClick={async () => {
              // Only a person with keys has something to decide. For all others it stays one tap.
              if ((await keys.look()) === 0) return outOfAll();
              out.clear();
              setEverywhere(true);
            }}
          >
            Sign out on all devices
          </button>
        )}
      </div>
      {!everywhere && <Note wrong={out.wrong}>{out.busy === "file" && !guest ? "Your device can ask for your face, finger or screen lock first." : null}</Note>}
      {everywhere && (
        <Dialog title="Sign out on all devices?" onClose={() => setEverywhere(false)} locked={out.busy !== null}>
          <p>Each device asks for your face, finger or screen lock the next time. Your rides and words stay.</p>
          <KeysStay keys={keys} busy={out.busy !== null} run={out.run} />
          <Note wrong={out.wrong} />
          <div className="keep-acts wide">
            <button type="button" className="btn main" aria-disabled={out.busy !== null} onClick={outOfAll}>
              Sign out on all devices
            </button>
            <button type="button" className="btn" disabled={out.busy !== null} onClick={() => setEverywhere(false)}>
              Stay signed in
            </button>
          </div>
        </Dialog>
      )}
      <button type="button" className="link mine-delete" onClick={() => { del.clear(); setSure(true); }}>
        {guest ? "Delete my progress" : "Delete my account"}
      </button>
      {sure && (
        <Dialog title={guest ? "Delete your progress?" : "Delete your account?"} onClose={() => setSure(false)} locked={del.busy !== null}>
          <p>
            This deletes {things}{guest ? "" : ", your ways to sign in, and your developer keys, which stop at once"}. Nobody can bring it back, and neither can we.
          </p>
          {!guest && <p className="keep-small">Your device can ask for your face, finger or screen lock first.</p>}
          <Note wrong={del.wrong} />
          <div className="keep-acts wide">
            <button
              type="button"
              className="btn danger"
              aria-disabled={del.busy !== null}
              onClick={() =>
                del.run("delete", "remove", async () => {
                  const next = await account.proved(() => account.remove());
                  setSure(false);
                  leave(next, guest ? "Your progress is deleted." : "Your account is deleted. Your phone can still list the old sign-in for this site. You can remove it in its password settings.");
                })
              }
            >
              {del.busy ? "Deleting" : guest ? "Delete my progress" : "Delete my account"}
            </button>
            <button type="button" className="btn" disabled={del.busy !== null} onClick={() => setSure(false)}>
              Keep it
            </button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
