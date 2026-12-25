import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";
import { plan } from "strict-ear";
import type { EarReport } from "../../../web/src/contract.ts";
import type { CheckReport } from "../src/check.ts";
import * as samples from "./api-samples.ts";
import { sources } from "../scripts/sources.mjs";
import { speech } from "./mock.ts";

// Checked by `npm run check`: a report of the /v1/ear contract is a report of `check`.
export const fits = (r: EarReport): CheckReport => r;

test("the WebAssembly module is made from the Rust code of today", () => {
  const built = readFileSync(new URL("../wasm/sources.txt", import.meta.url), "utf8").trim();
  assert.equal(built, sources(), "crates/ear changed: run crates/ear-wasm/build.sh");
});

test("the ear answers in every language of the contract", async () => {
  for (const lang of Object.keys(samples.langs) as (keyof typeof samples.langs)[]) assert.equal((await plan("a b", lang)).words.length, 2, lang);
});

test("the command line says when nobody has scored the ear on a language", async () => {
  const { samples: pcm, sampleRate } = speech("घर घर");
  const wav = Buffer.alloc(44 + pcm.byteLength);
  wav.write("RIFF", 0), wav.writeUInt32LE(36 + pcm.byteLength, 4), wav.write("WAVEfmt ", 8), wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20), wav.writeUInt16LE(1, 22), wav.writeUInt32LE(sampleRate, 24), wav.writeUInt32LE(sampleRate * 2, 28);
  wav.writeUInt16LE(2, 32), wav.writeUInt16LE(16, 34), wav.write("data", 36), wav.writeUInt32LE(pcm.byteLength, 40);
  Buffer.from(pcm.buffer).copy(wav, 44);
  const clip = join(mkdtempSync(join(tmpdir(), "strict-ear-")), "clip.wav");
  writeFileSync(clip, wav);

  let mark = {};
  const http = createServer((req, res) => {
    req.resume().on("end", () => res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ lang: "ne-IN", meant: "घर घर", heard: "घर घर", score: 100, words: [], ms: 1, ...mark })));
  }).listen(0, "127.0.0.1");
  await new Promise((done) => http.once("listening", done));
  const bin = new URL("../bin/strict-ear.js", import.meta.url).pathname;
  const run = async () => (await promisify(execFile)(process.execPath, [bin, "check", clip, "घर घर", "--lang", "ne-IN", "--endpoint", `http://127.0.0.1:${(http.address() as AddressInfo).port}/v1/ear`])).stdout;
  try {
    assert.doesNotMatch(await run(), /not measured/);
    mark = { measured: false };
    assert.match(await run(), /not measured: nobody has scored the ear on this language/);
  } finally {
    http.close();
  }
});
