import { expect, it } from "vitest";
import type { OwnPlace } from "../contract";
import RECORDED from "./example.json";
import { sceneOf } from "./scene";

it.each<[role: string, place: OwnPlace, goal: string, scene: string]>([
  // The model says "ride" for the first four.
  ["bus conductor", "ride", "Get off at the right stop", "bus"],
  ["ticket clerk", "ride", "Buy a ticket to Mysuru", "counter"],
  ["delivery rider", "ride", "Get the parcel today", "room"],
  ["truck driver", "ride", "Move the furniture", "room"],
  ["bus conductor", "counter", "Buy a bus ticket", "bus"],
  ["auto driver", "ride", "Get to your bus in time", "ride"],
  ["taxi driver", "ride", "Get to the airport", "ride"],
  ["driver", "ride", "Get a ride to the museum", "ride"],
  ["driver", "ride", "Get off at my bus stop", "room"],
  ["auto mechanic", "ride", "Get the auto repaired", "room"],
  ["hotel clerk", "home", "Get a quiet room", "counter"],
  ["boss", "home", "Get Friday evening free", "room"],
  ["pharmacist", "clinic", "Ask for the prescribed medicine", "counter"],
  ["tailor", "counter", "Get the shirt made smaller", "counter"],
  ["bank clerk", "counter", "Open an account", "counter"],
  ["doctor", "clinic", "Tell where it hurts", "clinic"],
  ["neighbour", "home", "Get the car moved", "home"],
  ["ಬಸ್ ಕಂಡಕ್ಟರ್", "ride", "ಸರಿಯಾದ ನಿಲ್ದಾಣದಲ್ಲಿ ಇಳಿಯಿರಿ", "bus"],
  ["बस कंडक्टर", "ride", "सही स्टॉप पर उतरें", "bus"],
  ["ड्राइवर", "ride", "सबसे जल्दी स्टेशन पहुँचें", "ride"],
  ["ବସ୍", "home", "ଛୁଟି ମାଗନ୍ତୁ", "room"],
])("%s (%s, %s) stands in: %s", (role, place, goal, scene) => expect(sceneOf({ role, place, goal })).toBe(scene));

it("the driver of the recorded talk has an auto in every language of the page", () => {
  const wrong = Object.entries(RECORDED).filter(([, { role, goal }]) => sceneOf({ role, goal, place: "ride" }) !== "ride");
  expect(wrong.map(([lang, { role }]) => [lang, role])).toEqual([]);
});

it("a conductor has a bus in every language of the page", () => {
  const roles = ["bus conductor", "बस कंडक्टर", "ಬಸ್ ಕಂಡಕ್ಟರ್", "பஸ் கண்டக்டர்", "బస్ కండక్టర్", "ബസ് കണ്ടക്ടർ", "বাস কন্ডাক্টর", "બસ કંડક્ટર", "ਬੱਸ ਕੰਡਕਟਰ", "ବସ୍ କଣ୍ଡକ୍ଟର"];
  expect(roles.filter((role) => sceneOf({ role, place: "ride" }) !== "bus")).toEqual([]);
});
