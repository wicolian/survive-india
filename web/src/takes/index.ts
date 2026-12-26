import { account } from "../account/api";
import { box } from "./box";
import { createTakes } from "./takes";

export const takes = createTakes({
  box,
  who: async () => {
    const me = await account.me();
    return me.who === "nobody" ? null : me.since;
  },
});
