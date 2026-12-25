// The whole life of an account in a real Chrome, with a virtual authenticator, through the client of web/src/account/api.
// Start dev.sh first. Then: CHROME=/path/to/chrome node browser-check.mjs
// One browser, and it is closed at the end. No packages: it speaks the DevTools protocol itself.

import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";

const base = process.env.BASE ?? "http://localhost:8895";
const profile = mkdtempSync(join(tmpdir(), "account-check-"));
const chrome = spawn(process.env.CHROME ?? "chrome", [
  "--headless=new", "--no-sandbox", "--disable-gpu", "--no-first-run", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "about:blank",
]);
const gone = new Promise((done) => chrome.once("exit", done));
let failed = 0;

try {
  const address = await new Promise((done, fail) => {
    let text = "";
    chrome.stderr.on("data", (d) => {
      const found = (text += d).match(/ws:\/\/\S+/);
      if (found) done(found[0]);
    });
    chrome.once("error", fail);
    setTimeout(() => fail(new Error(`Chrome did not start: ${text}`)), 20_000).unref();
  });
  const send = await connect(address);
  await run(send).finally(() => send("Browser.close").catch(() => {}));
} catch (e) {
  failed++;
  console.log("FAIL", e.message);
} finally {
  setTimeout(() => chrome.kill("SIGKILL"), 5000).unref();
  await gone;
  rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);

async function run(send) {
  console.log((await send("Browser.getVersion")).product);
  // Rows of an earlier run would hide what the delete at the end leaves behind.
  sql("DELETE FROM players");
  const phone = await device(send);
  const play = (id, paid) => `account.addPlay({ id: "${id}", city: "bengaluru", scene: "bengaluru-auto", won: true, paid: ${paid} })`;

  check("nobody at first", (await phone.run("account.me()")).who, "nobody");
  check("a play makes a guest", (await phone.run(play("play-0001", 180))).wins, 1);
  await phone.run(`account.addSlips({ slips: [{ lang: "kn-IN", meant: "ಹಳ್ಳಿ", heard: "ಹಲ್ಲಿ" }] })`);
  check("who", (await phone.run("account.me()")).who, "guest");
  const before = await phone.run("account.progress()");

  const saved = await phone.run("account.save()");
  check("register: the guest is an account", [saved.who, saved.passkeys.length], ["account", 1]);
  check("the progress is the same", await phone.run("account.progress()"), before);
  check("page scripts see no cookie", await phone.run("document.cookie"), "");
  check("the same device once more", await phone.fails("account.save()"), "already");

  check("sign out", (await phone.run("account.signOut()")).who, "nobody");
  check("progress is closed", await phone.fails("account.progress()"), "session");
  check("sign in without a name", (await phone.run("account.signIn()")).who, "account");
  check("the progress is back", await phone.run("account.progress()"), before);

  // A second device: a new browser profile, with the passkey synced to it.
  const laptop = await device(send);
  const [passkey] = (await phone.keys()).credentials;
  await laptop.add(passkey);
  await laptop.run(play("play-0002", 150));
  const there = await laptop.run("account.signIn()");
  check("a second device, played as a guest first", [there.who, there.merged], ["account", true]);
  const both = await phone.run("account.progress()");
  check("both devices see both plays", [both.wins, both.scenes[0].bestPaid], [2, 150]);
  check("slip words on the second device", (await laptop.run("account.slips()")).map((s) => s.heard), ["ಹಲ್ಲಿ"]);

  // This authenticator counts its uses. The phone did not hear of the laptop's use, so it looks like a copy.
  check("a counter that is behind", await phone.fails("account.signIn()"), "cloned");
  await phone.replace((await laptop.keys()).credentials[0]);
  check("after the two are in step", (await phone.run("account.signIn()")).who, "account");

  await phone.verified(false);
  check("no finger, face or PIN", await phone.fails("account.signIn()"), "cancelled");
  await phone.verified(true);

  const { key, secret } = await phone.run(`account.makeKey("my app", 1.6)`);
  const ear = (k) => `fetch("/v1/ear", { method: "POST", headers: { authorization: "Bearer ${k}" } }).then((r) => r.status)`;
  // Each call takes 1 rupee, costs 0.25 and gives the rest back. After three calls 0.75 is spent, so 1 more is too much.
  check("four calls to the ear with a key", [await phone.run(ear(secret)), await phone.run(ear(secret)), await phone.run(ear(secret)), await phone.run(ear(secret))], [200, 200, 200, 429]);
  const usage = await phone.run("account.usage()");
  check("usage", [usage.spentRupees, usage.days[0].calls, usage.days[0].seconds], [0.75, 3, 10.5]);
  await phone.run(`account.revokeKey("${key.id}")`);
  check("a revoked key", await phone.run(ear(secret)), 401);

  // The sign-in is made old by hand: nobody waits 10 minutes here.
  sql("UPDATE sessions SET proved_at = 0");
  check("a new key needs a fresh sign-in", await phone.fails(`account.makeKey("two")`), "fresh");
  const second = await phone.run(`account.proved(() => account.makeKey("two"))`);
  check("the prompt comes, and it works", second.key.name, "two");
  sql("UPDATE sessions SET proved_at = 0");
  check("an export needs it too", await phone.fails("account.exportData()"), "fresh");
  check("the export after the prompt", (await phone.run("account.proved(() => account.exportData())")).plays.length, 2);
  // 12 calls at the same moment. The account has 1.25 rupees left and each call takes 1 first, so 1 or 2 can pass.
  const passed = (await phone.run(`Promise.all(Array.from({ length: 12 }, () => ${ear(second.secret)}))`)).filter((s) => s === 200).length;
  check("12 calls at once do not pass the limit together", passed === 1 || passed === 2, true);
  sql("UPDATE sessions SET proved_at = 0");
  check("to revoke all keys needs it too", await phone.fails("account.revokeAllKeys()"), "fresh");
  check("all keys are revoked", (await phone.run("account.proved(() => account.revokeAllKeys())")).filter((k) => !k.revokedAt).length, 0);
  check("the second key is dead", await phone.run(ear(second.secret)), 401);
  sql("UPDATE sessions SET proved_at = 0");
  check("delete needs it too", await phone.fails("account.remove()"), "fresh");
  check("delete", (await phone.run("account.proved(() => account.remove())")).who, "nobody");
  check("the other device is out", (await laptop.run("account.me()")).who, "nobody");
  check("the passkey opens nothing", await phone.fails("account.signIn()"), "unknown_passkey");
  const rows = sql("SELECT (SELECT COUNT(*) FROM players) + (SELECT COUNT(*) FROM passkeys) + (SELECT COUNT(*) FROM sessions) + (SELECT COUNT(*) FROM plays) + (SELECT COUNT(*) FROM slips) + (SELECT COUNT(*) FROM api_keys) + (SELECT COUNT(*) FROM key_days) AS n");
  check("rows left in the database", rows, 0);

  // The same server under another name: a passkey page there is another site.
  const other = await device(send, base.replace("localhost", "127.0.0.1"));
  check("another origin", await other.fails("account.guest()"), "origin");
}

function check(name, got, want) {
  const good = isDeepStrictEqual(got, want);
  if (!good) failed++;
  console.log(good ? "ok  " : "FAIL", name, good ? "" : `wanted ${JSON.stringify(want)}, got ${JSON.stringify(got)}`);
}

/** Runs SQL on the local D1 of dev.sh. Gives `n` of the first row. */
function sql(text) {
  const out = execFileSync("npx", ["--yes", "wrangler@4.177.0", "d1", "execute", "account-example", "--local", "--json", "--command", text], { cwd: import.meta.dirname });
  return JSON.parse(out)[0].results[0]?.n;
}

/** A browser profile of its own, with its own authenticator. */
async function device(send, at = base) {
  const { browserContextId } = await send("Target.createBrowserContext");
  const { targetId } = await send("Target.createTarget", { url: `${at}/`, browserContextId });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  const to = (method, params) => send(method, params, sessionId);
  await to("WebAuthn.enable");
  const { authenticatorId } = await to("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true,
      automaticPresenceSimulation: true, defaultBackupEligibility: true, defaultBackupState: true,
    },
  });
  const run = async (code) => {
    const { result, exceptionDetails } = await to("Runtime.evaluate", { expression: code, awaitPromise: true, returnByValue: true, userGesture: true });
    if (exceptionDetails) throw new Error(`${code}: ${exceptionDetails.exception?.description ?? exceptionDetails.text}`);
    return result.value;
  };
  for (let i = 0; !(await run("window.ready === true")); i++) {
    if (i > 100) throw new Error("the page did not load");
    await new Promise((r) => setTimeout(r, 50));
  }
  return {
    run,
    /** The reason of a call that must fail. */
    fails: (code) => run(`${code}.then(() => "it worked", (e) => e.reason ?? String(e))`),
    keys: () => to("WebAuthn.getCredentials", { authenticatorId }),
    add: (credential) => to("WebAuthn.addCredential", { authenticatorId, credential }),
    replace: async (credential) => {
      await to("WebAuthn.removeCredential", { authenticatorId, credentialId: credential.credentialId });
      await to("WebAuthn.addCredential", { authenticatorId, credential });
    },
    verified: (isUserVerified) => to("WebAuthn.setUserVerified", { authenticatorId, isUserVerified }),
  };
}

async function connect(address) {
  const socket = new WebSocket(address);
  await new Promise((done, fail) => ((socket.onopen = done), (socket.onerror = () => fail(new Error("no DevTools")))));
  const open = new Map();
  let last = 0;
  socket.onmessage = ({ data }) => {
    const { id, result, error } = JSON.parse(data);
    const waiting = open.get(id);
    if (!waiting) return;
    open.delete(id);
    clearTimeout(waiting.timer);
    error ? waiting.fail(new Error(error.message)) : waiting.done(result);
  };
  return (method, params = {}, sessionId) =>
    new Promise((done, fail) => {
      const id = ++last;
      const timer = setTimeout(() => fail(new Error(`no answer to ${method} in 20 s`)), 20_000);
      open.set(id, { done, fail, timer });
      socket.send(JSON.stringify({ id, method, params, sessionId }));
    });
}
