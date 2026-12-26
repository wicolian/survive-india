import { expect, test } from "vitest";
import { tongue } from "./tongue";

const PAGE = '<p>He asks <b>300</b>. <a href="/play/">Pay <span lang="kn">ನೂರು</span></a></p>';

test("the other language can turn the order around, and each link keeps its address", () => {
  const t = tongue({ "He asks <1>300</1>. <2>Pay <3/></2>": "<2><3/> दीजिए</2>। वह <1>300</1> माँगता है।" });
  expect(t.html(PAGE)).toBe('<p><a href="/play/"><span lang="kn">ನೂರು</span> दीजिए</a>। वह <b>300</b> माँगता है।</p>');
  expect(t.wrong()).toEqual([]);
});

test("a text without words, a lost link and an old key are all reported", () => {
  const none = tongue({ "An old text": "पुराना" });
  none.html('<img alt="A lizard"><p>New text</p>');
  expect(none.wrong()).toHaveLength(2);
  expect(none.unused()).toEqual(["An old text"]);
  const lost = tongue({ "He asks <1>300</1>. <2>Pay <3/></2>": "वह <1>300</1> माँगता है।" });
  lost.html(PAGE);
  expect(lost.wrong()).toHaveLength(1);
});
