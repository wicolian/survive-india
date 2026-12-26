import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { sarvam, speech } from "../../strict-ear/test/mock.ts";

// A real client starts the built server as a program. Only Sarvam is a stand-in, on a local port.
const meant = "ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ";
const said = speech("ನಮ್ಮ ಹಲ್ಲಿ ತುಂಬಾ ದೂರ ಇದೆ");
const mock = sarvam({ forgive: { ಹಲ್ಲಿ: "ಹಳ್ಳಿ" } });
let http: Server;
let client: Client;

async function start(env: Record<string, string>): Promise<Client> {
  const c = new Client({ name: "test", version: "1.0.0" });
  await c.connect(new StdioClientTransport({ command: process.execPath, args: [new URL("../dist/index.js", import.meta.url).pathname], env }));
  return c;
}

before(async () => {
  http = createServer(async (req, res) => {
    const body = await new Request("http://mock", { method: "POST", headers: req.headers as Record<string, string>, body: req as unknown as ReadableStream, duplex: "half" } as RequestInit).formData();
    const answer = await mock.fetch(`http://mock${req.url}`, { method: "POST", headers: req.headers as Record<string, string>, body });
    res.writeHead(answer.status, { "content-type": "application/json" }).end(await answer.text());
  }).listen(0, "127.0.0.1");
  await new Promise((done) => http.once("listening", done));
  client = await start({ SARVAM_API_KEY: "k", SARVAM_URL: `http://127.0.0.1:${(http.address() as AddressInfo).port}` });
});
after(async () => {
  await client.close();
  http.close();
});

test("an agent learns which word to ask for again", async () => {
  const pcm = Buffer.from(said.samples.buffer).toString("base64");
  const r = await client.callTool({ name: "ear_check", arguments: { meant, lang: "kn-IN", audio_base64: pcm, pcm_rate: said.sampleRate } });
  const data = r.structuredContent as { heard: string; sayAgain: string[]; words: { verdict: string; heardRoman: string; slip?: { kind: string; syllables: string[] } }[] };
  assert.equal(data.heard, meant);
  assert.deepEqual(data.sayAgain, ["ಹಳ್ಳಿ"]);
  assert.deepEqual([data.words[1]!.heardRoman, data.words[1]!.slip!.kind, data.words[1]!.slip!.syllables], ["halli", "retroflex", ["ಳ್ಳಿ"]]);
  // A client that shows only text gets the same news.
  assert.match((r.content as { text: string }[])[0]!.text, /haLLi\) was said as ಹಲ್ಲಿ \(halli\): retroflex/);
});

test("an agent gets the single listens only when it asks for them", async () => {
  const pcm = Buffer.from(said.samples.buffer).toString("base64");
  const ask = async (more: object) => (await client.callTool({ name: "ear_check", arguments: { meant, lang: "kn-IN", audio_base64: pcm, pcm_rate: said.sampleRate, ...more } })).structuredContent as { listens?: { words: number[]; text: string }[] };
  assert.equal((await ask({})).listens, undefined);
  const before = mock.calls.length;
  const { listens } = await ask({ listens: true });
  assert.equal(listens?.length, mock.calls.length - before);
  assert.deepEqual(listens.find((l) => l.words.length === 1 && l.words[0] === 1)?.text, "ಹಲ್ಲಿ");
});

test("the tools without audio say what a learner may get wrong", async () => {
  const near = await client.callTool({ name: "ear_rivals", arguments: { word: "ಹಳ್ಳಿ", lang: "kn-IN", most: 3 } });
  const { rivals } = near.structuredContent as { rivals: { text: string; kind: string }[] };
  assert.equal(rivals.length, 3);
  assert.deepEqual([rivals[0]!.text, rivals[0]!.kind], ["ಹಲ್ಲಿ", "retroflex"]);
  const plan = await client.callTool({ name: "ear_plan", arguments: { meant, lang: "kn-IN" } });
  assert.equal((plan.structuredContent as { listens: number }).listens, 6);
});

test("a call that cannot work tells the agent what to change", async () => {
  const why = async (c: Client, args: Record<string, unknown>) => {
    const r = await c.callTool({ name: "ear_check", arguments: { meant, lang: "kn-IN", ...args } });
    assert.equal(r.isError, true);
    return (r.content as { text: string }[])[0]!.text;
  };
  assert.match(await why(client, {}), /audio_path or audio_base64/);
  assert.match(await why(client, { audio_path: "/no/such.wav" }), /no file at \/no\/such\.wav/);
  assert.match(await why(client, { audio_path: new URL(import.meta.url).pathname }), /not a WAV file/);
  const noKey = await start({});
  assert.match(await why(noKey, { audio_base64: Buffer.from(said.samples.buffer).toString("base64"), pcm_rate: 16_000 }), /SARVAM_API_KEY/);
  await noKey.close();
});
