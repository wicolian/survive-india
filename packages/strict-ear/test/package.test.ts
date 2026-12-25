import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { plan } from "strict-ear";
import type { EarReport } from "../../../web/src/contract.ts";
import type { CheckReport } from "../src/check.ts";
import * as samples from "./api-samples.ts";
import { sources } from "../scripts/sources.mjs";

// Checked by `npm run check`: a report of the /v1/ear contract is a report of `check`.
export const fits = (r: EarReport): CheckReport => r;

test("the WebAssembly module is made from the Rust code of today", () => {
  const built = readFileSync(new URL("../wasm/sources.txt", import.meta.url), "utf8").trim();
  assert.equal(built, sources(), "crates/ear changed: run crates/ear-wasm/build.sh");
});

test("the ear answers in every language of the contract", async () => {
  for (const lang of Object.keys(samples.langs) as (keyof typeof samples.langs)[]) assert.equal((await plan("a b", lang)).words.length, 2, lang);
});
