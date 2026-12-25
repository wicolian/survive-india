import { useEffect, useRef, useState, type FormEvent } from "react";
import { copy } from "../site/common";
import { account, type ApiKey, type Me, type Usage } from "./api";
import { Dialog } from "./Dialog";
import { Door } from "./Door";
import { Note } from "./Note";
import { useMe, useTask } from "./use";
import { UsageChart } from "./UsageChart";
import { onDay, rupees, trouble, type Trouble } from "./words";

const CLIP = "https://raw.githubusercontent.com/wicolian/survive-india/main/packages/strict-ear/examples/clips/lizard.wav";
const LINE = "ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ";
const KEYS = 5;

interface Desk {
  keys: ApiKey[];
  usage: Usage;
}

export function DevelopersPage() {
  const { me, setMe, lost, ask } = useMe();
  const [desk, setDesk] = useState<Desk | null>(null);
  const [failed, setFailed] = useState<Trouble | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const mine = me?.who === "account";

  const load = () => {
    setFailed(null);
    Promise.all([account.keys(), account.usage()]).then(
      ([keys, usage]) => setDesk({ keys, usage }),
      (e) => setFailed(trouble(e, "load")),
    );
  };
  useEffect(() => {
    if (mine) load();
  }, [mine]);

  const wrong = lost ?? failed;
  const live = desk?.keys.filter((k) => !k.revokedAt) ?? [];
  return (
    <>
      <div className="dev-first">
        {wrong ? (
          <section className="dev-box">
            <h2>Your keys did not load</h2>
            <p>{wrong.text}</p>
            <div className="keep-acts">
              <button type="button" className="btn main" onClick={lost ? ask : load}>
                Try again
              </button>
            </div>
          </section>
        ) : !me || (mine && !desk) ? (
          <section className="dev-box" role="status">
            <h2>Your keys</h2>
            <p>Getting your keys.</p>
            <span className="blank" />
          </section>
        ) : !mine ? (
          <section className="dev-box">
            <h2>Make a Survive India key</h2>
            <p>Use your account to track calls and set a daily limit. Sign in with your screen lock. No card needed.</p>
            <Door first="save" save="Make an account" onIn={(m: Me) => setMe(m)} />
          </section>
        ) : secret ? (
          <Secret secret={secret} done={() => setSecret(null)} />
        ) : (
          <MakeKey
            count={live.length}
            most={desk!.usage.accountCapRupees}
            onMade={(key, text) => {
              setDesk((d) => d && { ...d, keys: [key, ...d.keys] });
              setSecret(text);
            }}
          />
        )}
        <Call keyed={!!mine && !!live.length} />
      </div>
      {mine && desk && !wrong && (
        <>
          <Keys keys={live} usage={desk.usage} onKeys={(keys) => setDesk((d) => d && { ...d, keys })} />
          <section className="mine-part">
            <h2>What you used</h2>
            <Today usage={desk.usage} />
            <UsageChart usage={desk.usage} keys={desk.keys} />
          </section>
        </>
      )}
    </>
  );
}

function MakeKey({ count, most, onMade }: { count: number; most: number; onMade: (key: ApiKey, secret: string) => void }) {
  const { busy, wrong, run } = useTask();
  const [name, setName] = useState("");
  const [cap, setCap] = useState(String(Math.min(10, most)));
  if (count >= KEYS)
    return (
      <section className="dev-box">
        <h2>You have {KEYS} keys</h2>
        <p>That is the limit. Revoke a key that you do not use, and you can make a new one.</p>
      </section>
    );
  const make = (e: FormEvent) => {
    e.preventDefault();
    void run("make", "key", async () => {
      const made = await account.proved(() => account.makeKey(name.trim() || "My key", Number(cap)));
      onMade(made.key, made.secret);
    });
  };
  return (
    <section className="dev-box">
      <h2>{count ? "Make another key" : "Make a key"}</h2>
      <form onSubmit={make}>
        <label>
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="My reading app" autoComplete="off" autoCapitalize="sentences" enterKeyHint="done" />
        </label>
        <label>
          Limit for one day, in rupees
          <input value={cap} onChange={(e) => setCap(e.target.value)} type="number" inputMode="decimal" min="0.5" max={most} step="0.5" required />
        </label>
        <p className="keep-small">All your keys together can use {rupees(most)} a day. We pay it. A day starts at midnight in India.</p>
        <div className="keep-acts">
          <button className="btn main" aria-disabled={busy !== null}>
            Make a key
          </button>
        </div>
        <Note wrong={wrong}>{busy ? "Your device can ask for your face, finger or screen lock first." : null}</Note>
      </form>
    </section>
  );
}

function Secret({ secret, done }: { secret: string; done: () => void }) {
  const head = useRef<HTMLHeadingElement>(null);
  useEffect(() => head.current?.focus(), []);
  return (
    <section className="dev-box dev-secret">
      <h2 ref={head} tabIndex={-1}>
        Copy your key now
      </h2>
      <p>We show it only once. Set SURVIVE_INDIA_KEY on your server before you run the example.</p>
      <code className="dev-key">{secret}</code>
      <div className="keep-acts">
        <Copy text={secret} main>
          Copy the key
        </Copy>
        <button type="button" className="btn" onClick={done}>
          I have it
        </button>
      </div>
      <p className="keep-small">Keep it on your server. Do not put it in a web page or a public repository.</p>
    </section>
  );
}

function Copy({ text, main, children }: { text: string; main?: boolean; children: string }) {
  const [how, setHow] = useState<"" | "Copied" | "Copy did not work. Select it by hand.">("");
  return (
    <button
      type="button"
      className={main ? "btn main" : "copy"}
      aria-live="polite"
      onClick={async () => {
        setHow((await copy(text)) ? "Copied" : "Copy did not work. Select it by hand.");
        setTimeout(() => setHow(""), 2500);
      }}
    >
      {how || children}
    </button>
  );
}

/** One paste that works: it gets a clip with a slip in it, and sends it. */
function Call({ keyed }: { keyed: boolean }) {
  const where = `${location.origin}/v1/ear`;
  const text = [
    `curl -fsSLO ${CLIP} &&`,
    `curl -sS ${where} \\`,
    ...(keyed ? ['  -H "Authorization: Bearer ${SURVIVE_INDIA_KEY:?Set SURVIVE_INDIA_KEY first}" \\'] : []),
    "  -F audio=@lizard.wav \\",
    "  -F lang=kn-IN \\",
    `  -F text="${LINE}"`,
  ].join("\n");
  return (
    <figure className="code dev-call">
      <figcaption>
        <span>{keyed ? "curl with your Survive India key" : "Guest request, no key"}</span>
        <Copy text={text}>Copy</Copy>
      </figcaption>
      <pre tabIndex={0}>
        <code>
          {text.split(/("[^"]*"|\bcurl\b)/).map((part, i) =>
            part.startsWith('"') ? (
              <i key={i} className="s">
                {part}
              </i>
            ) : part === "curl" ? (
              <i key={i} className="k">
                {part}
              </i>
            ) : (
              part
            ),
          )}
        </code>
      </pre>
    </figure>
  );
}

function Today({ usage }: { usage: Usage }) {
  const { spentRupees: spent, accountCapRupees: cap } = usage;
  const left = Math.max(0, cap - spent);
  return (
    <div className="dev-today">
      <p>
        {left > 0 ? (
          <>
            <b>{rupees(left)}</b> left today, of {rupees(cap)}.
          </>
        ) : (
          <>
            <b>Nothing left today.</b> Your keys work again at midnight in India.
          </>
        )}
      </p>
      <meter min={0} max={cap} value={Math.min(spent, cap)} aria-label="Used today, in rupees">
        {rupees(spent)} of {rupees(cap)}
      </meter>
    </div>
  );
}

function Keys({ keys, usage, onKeys }: { keys: ApiKey[]; usage: Usage; onKeys: (k: ApiKey[]) => void }) {
  const { busy, wrong, run, clear } = useTask();
  const [going, setGoing] = useState<ApiKey | null>(null);
  if (!keys.length) return null;
  const today = (id: string) => usage.days.filter((d) => d.key === id && d.day === usage.today).reduce((n, d) => n + d.rupees, 0);
  return (
    <section className="mine-part">
      <h2>Your keys</h2>
      <ul className="mine-list">
        {keys.map((k) => (
          <li key={k.id}>
            <div>
              <h3>{k.name}</h3>
              <p>
                <code>si_ear_{k.hint.replace(/^si_ear_/, "")}...</code> Made {onDay(k.madeAt)}, {k.usedAt ? `last used ${onDay(k.usedAt)}` : "not used yet"}. {rupees(today(k.id))} of {rupees(k.capRupees)} used today.
              </p>
            </div>
            <button type="button" className="link" onClick={() => { clear(); setGoing(k); }}>
              Revoke<span className="sr"> {k.name}</span>
            </button>
          </li>
        ))}
      </ul>
      {going && (
        <Dialog title={`Revoke "${going.name}"?`} onClose={() => setGoing(null)} locked={busy !== null}>
          <p>Every program that uses this key stops at once. You cannot turn it on again, but you can make a new key.</p>
          <Note wrong={wrong} />
          <div className="keep-acts wide">
            <button
              type="button"
              className="btn danger"
              aria-disabled={busy !== null}
              onClick={async () => {
                const ok = await run("revoke", "remove", async () => onKeys(await account.revokeKey(going.id)));
                if (ok) setGoing(null);
              }}
            >
              Revoke the key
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
