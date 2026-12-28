import { readFileSync } from "node:fs";

/** "Can you get Manju below ₹200?": the number of each city. The front page has it, crates/engine/tests/dare.rs checks it, and the
 *  build gives the same one to the ride. */
const lines = JSON.parse(readFileSync(new URL("../src/site/literal/lines.json", import.meta.url), "utf8"));

export const dares = { __DARES__: JSON.stringify(Object.fromEntries(lines.map((l) => [l.scene, l.ride.below]))) };
