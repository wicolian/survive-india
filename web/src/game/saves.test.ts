import { expect, it } from "vitest";
import { createSaves } from "./saves";

it("promises that a word comes back only when the account has it in its list", async () => {
  const saves = createSaves();
  const word = { lang: "kn-IN", meant: "ಹಳ್ಳಿ" } as const;
  const other = { lang: "kn-IN", meant: "ಅಣ್ಣ", right: 0 };
  const answers = [[other, { ...word, right: 0 }], [other], []];

  saves.write(async () => answers[0], [word]);
  await saves.idle();
  expect(saves.how(word)).toBe("kept");
  for (const answer of answers.slice(1)) {
    saves.write(async () => answer, [word]);
    await saves.idle();
    expect(saves.how(word)).toBeUndefined();
  }
});
