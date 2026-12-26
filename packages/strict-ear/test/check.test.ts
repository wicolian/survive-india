import assert from "node:assert/strict";
import { test } from "node:test";
import { check, EarError, type CheckReport } from "strict-ear";
import { samplesOf, sarvam, speech } from "./mock.ts";

// "Our village is very far". The speaker says "halli" (lizard) in place of "haLLi" (village).
const meant = "ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ";
const said = "ನಮ್ಮ ಹಲ್ಲಿ ತುಂಬಾ ದೂರ ಇದೆ";
const audio = speech(said);
const forgive = { ಹಲ್ಲಿ: "ಹಳ್ಳಿ" };
const lang = "kn-IN";
const verdicts = (r: CheckReport) => r.words.map((w) => w.verdict).join(" ");
const refused = (code: string, words = /./) => (e: unknown) => e instanceof EarError && e.code === code && words.test(e.message);

test("own key: finds the slip that the whole-line transcript hides", async () => {
  const mock = sarvam({ forgive });
  const r = await check({ meant, lang, audio, apiKey: "k", fetch: mock.fetch });
  assert.equal(r.heard, meant, "the transcript alone looks perfect");
  assert.equal(verdicts(r), "ok slip ok ok ok");
  const word = r.words[1]!;
  assert.deepEqual([word.meantRoman, word.heard, word.heardRoman], ["haLLi", "ಹಲ್ಲಿ", "halli"]);
  assert.deepEqual([word.slip?.kind, word.slip?.at, word.aksharas.map((a) => a.ok)], ["retroflex", [1], [true, false]]);
  assert.match(word.slip!.tip, /tongue/);
  assert.ok(r.score < 100);
  // Every listen is on the bill, and each one is paid as a whole second or more.
  assert.equal(r.usage?.calls, mock.calls.length);
  assert.ok(r.usage.calls > 5 && r.usage.seconds >= r.usage.calls);
  assert.ok(mock.calls.every((c) => c.key === "k" && c.form.model === "saaras:v4" && c.form.language_code === lang));
});

test("own key: a word whose listen fails is in doubt, never wrong and never right", async () => {
  const trouble = (c: { said: string }) => (c.said !== said && c.said.includes("ಹಲ್ಲಿ") ? Response.json({ error: { message: "bad" } }, { status: 400 }) : undefined);
  const mock = sarvam({ forgive, trouble });
  const r = await check({ meant, lang, audio, apiKey: "k", fetch: mock.fetch });
  assert.equal(verdicts(r), "ok unsure ok ok ok");
  assert.equal(r.words[1]!.slip, undefined);
  assert.equal(r.score, 100);
  assert.deepEqual([r.reading?.inDoubt, r.reading?.changed], [[1], []]);
  assert.ok(r.usage!.lost > 0);
  assert.equal(r.usage!.calls + r.usage!.lost, mock.calls.length);
});

test("own key: the report holds every listen, also the one that hides the slip and the one that failed", async () => {
  const trouble = (c: { said: string }) => (c.said === "ದೂರ ಇದೆ" ? Response.json({ error: { message: "bad" } }, { status: 400 }) : undefined);
  const mock = sarvam({ forgive, trouble });
  const r = await check({ meant, lang, audio, apiKey: "k", fetch: mock.fetch });
  assert.equal(r.listens?.length, mock.calls.length);
  assert.deepEqual(r.listens.map((l) => l.mode).sort(), mock.calls.map((c) => c.form.mode).sort());
  const of = r.listens.filter((l) => l.words.includes(1));
  assert.deepEqual([of[0]!.text, of[0]!.wrote![1]], [meant, "ಹಳ್ಳಿ"]);
  assert.ok(of.length > 1 && of.slice(1).every((l) => l.wrote![l.words.indexOf(1)] === "ಹಲ್ಲಿ" && l.to - l.from < of[0]!.to));
  assert.deepEqual(r.listens.filter((l) => l.failed).map((l) => [l.words, l.text, l.wrote]), [[[3, 4], "", undefined]]);
});

test("own key: tries again when Sarvam is busy, and says so when it stays busy", async () => {
  const busy = () => Response.json({ error: { message: "slow down" } }, { status: 429, headers: { "retry-after": "0" } });
  const once = await check({ meant, lang, audio, apiKey: "k", fetch: sarvam({ trouble: (_, n) => (n === 1 ? busy() : undefined) }).fetch });
  assert.equal(once.heard, "ನಮ್ಮ ಹಲ್ಲಿ ತುಂಬಾ ದೂರ ಇದೆ");
  await assert.rejects(check({ meant, lang, audio, apiKey: "k", fetch: sarvam({ trouble: busy }).fetch }), refused("busy"));
});

test("own key: a wrong key stops at once", async () => {
  const mock = sarvam({ trouble: () => Response.json({ error: { message: "x" } }, { status: 403 }) });
  await assert.rejects(check({ meant, lang, audio, apiKey: "no", fetch: mock.fetch }), refused("key"));
  assert.equal(mock.calls.length, 1);
});

test("a bad call is refused before any request is sent", async () => {
  const mock = sarvam();
  const ask = { meant, lang, audio, apiKey: "k", fetch: mock.fetch } as const;
  const quiet = (seconds: number) => ({ samples: new Int16Array(16_000 * seconds), sampleRate: 16_000 });
  await assert.rejects(check({ ...ask, audio: quiet(2) }), refused("audio", /silent/));
  await assert.rejects(check({ ...ask, audio: quiet(31) }), refused("audio", /31\.0 seconds/));
  await assert.rejects(check({ ...ask, audio: new TextEncoder().encode("ID3 an mp3 file") }), refused("audio", /ffmpeg/));
  await assert.rejects(check({ ...ask, meant: " " }), refused("input", /empty/));
  await assert.rejects(check({ ...ask, meant: "?!" }), refused("input", /no words/));
  await assert.rejects(check({ ...ask, lang: "de-DE" as "kn-IN" }), refused("input", /de-DE/));
  await assert.rejects(check({ ...ask, apiKey: "" }), refused("input", /apiKey/));
  assert.equal(mock.calls.length, 0);
});

test("own key: marks a passage the way a teacher does", async () => {
  // The reader changes "haLLi", says "tumbaa" twice and stops before "ide".
  const r = await check({ meant, lang, audio: speech("ನಮ್ಮ ಹಲ್ಲಿ ತುಂಬಾ ತುಂಬಾ ದೂರ"), apiKey: "k", fetch: sarvam({ forgive }).fetch });
  const { added, seconds, correctPerMinute, ...marks } = r.reading!;
  assert.deepEqual(marks, { correct: 3, inDoubt: [], skipped: [4], changed: [1] });
  assert.deepEqual(added.map((w) => w.text), ["ತುಂಬಾ"]);
  assert.equal(correctPerMinute, Math.round((3 * 60) / seconds));
});

test("the caller can stop a check", async () => {
  const stop = new AbortController();
  const slow = ((_: unknown, init: RequestInit) =>
    new Promise((_, no) => {
      init.signal!.addEventListener("abort", () => no(init.signal!.reason));
      stop.abort();
    })) as typeof fetch;
  await assert.rejects(check({ meant, lang, audio, apiKey: "k", fetch: slow, signal: stop.signal }), { name: "AbortError" });
});

test("hosted: sends the contract of /v1/ear and gives its report back", async () => {
  const report = { lang, meant, heard: meant, score: 100, words: [], ms: 5 };
  let sent: FormData | undefined;
  const ear = (async (url: string, init: RequestInit) => {
    assert.equal(url, "https://ear.test/v1/ear");
    sent = init.body as FormData;
    return Response.json(report);
  }) as typeof fetch;
  assert.deepEqual(await check({ meant, lang, audio, ui: "hi-IN", endpoint: "https://ear.test/v1/ear", fetch: ear }), report);
  assert.deepEqual(["text", "lang", "ui"].map((k) => sent!.get(k)), [meant, lang, "hi-IN"]);
  assert.deepEqual(samplesOf(new Uint8Array(await (sent!.get("audio") as Blob).arrayBuffer())), audio.samples);
});

test("hosted: an ApiError keeps its name, its reason and its wait", async () => {
  const ask = (status: number, body: unknown) =>
    check({ meant, lang, audio, endpoint: "https://ear.test/v1/ear", fetch: (async () => Response.json(body, { status })) as typeof fetch });
  await assert.rejects(ask(429, { error: "budget", message: "The street is closed for today." }), refused("budget", /closed/));
  await assert.rejects(ask(400, { error: "audio", message: "We could not hear you.", detail: "the clip is silent" }), refused("audio", /the clip is silent/));
  await assert.rejects(ask(200, { hello: "a page that is not an ear" }), refused("server", /URL/));
});

test("an answer that is not JSON is shown, with its status", async () => {
  const ask = (body: string, status: number) =>
    check({ meant, lang, audio, endpoint: "https://ear.test/v1/ear", fetch: (async () => new Response(body, { status })) as typeof fetch });
  await assert.rejects(ask("error code: 1010", 403), refused("input", /403: error code: 1010/));
  await assert.rejects(ask("<html>\n<title>Sign in</title>", 200), refused("server", /<html> <title>Sign in/));
});

test("a report shows what a normal ear wrote, next to what was said", async () => {
  // The word is in the line twice. It is said right first, and wrong the second time.
  const line = "ಹಳ್ಳಿ ದೂರ ಹಳ್ಳಿ";
  const r = await check({ meant: line, lang, audio: speech("ಹಳ್ಳಿ ದೂರ ಹಲ್ಲಿ"), apiKey: "k", fetch: sarvam({ forgive }).fetch });
  assert.deepEqual([r.plain, r.plainRoman], [line, "haLLi duura haLLi"]);
  assert.deepEqual(r.words.map((w) => [w.verdict, w.plain, w.heard]), [["ok", "ಹಳ್ಳಿ", "ಹಳ್ಳಿ"], ["ok", "ದೂರ", "ದೂರ"], ["slip", "ಹಳ್ಳಿ", "ಹಲ್ಲಿ"]]);
  const unforgiving = await check({ meant, lang, audio, apiKey: "k", fetch: sarvam().fetch });
  assert.equal(unforgiving.words[1]!.plain, "ಹಲ್ಲಿ", "the transcript shows the slip too");
});

test("a slip says if only the word alone showed it, so an app can ask once more before it blames", async () => {
  const hear = (from: number) => check({ meant, lang, audio, apiKey: "k", fetch: sarvam({ forgive, from }).fetch });
  const [together, alone] = [await hear(3), await hear(2)];
  assert.deepEqual([together, alone].map((r) => [verdicts(r), r.words[1]!.proof]), [["ok slip ok ok ok", "together"], ["ok slip ok ok ok", "alone"]]);
  assert.ok(!("proof" in alone.words[0]!), "a word said right has no proof of a slip");
});
