import { useCallback, useEffect, useRef, useState } from "react";
import { account } from "./api";
import type { useTask } from "./use";
import { many } from "./words";

export interface LiveKeys {
  /** How many API keys of this account work now. `null`: we could not find out. */
  count: number | null;
  /** Asks again, because a key can be made in another tab. */
  look: () => Promise<number | null>;
  revokeAll: () => Promise<void>;
}

export function useLiveKeys(on: boolean): LiveKeys {
  const [count, setCount] = useState<number | null>(null);
  const look = useCallback(async () => {
    const found = await account.keys().then((keys) => keys.filter((k) => !k.revokedAt).length, () => null);
    setCount(found);
    return found;
  }, []);
  const revokeAll = useCallback(async () => {
    await account.proved(() => account.revokeAllKeys());
    setCount(0);
  }, []);
  useEffect(() => {
    if (on) void look();
  }, [on, look]);
  return { count, look, revokeAll };
}

/**
 * For a dialog that locks other devices out. An API key works without a device, so it does not stop there.
 * The person reads that before the step, and can stop the keys in the same place.
 */
export function KeysStay({ keys, busy, run }: { keys: LiveKeys; busy: boolean; run: ReturnType<typeof useTask>["run"] }) {
  const [gone, setGone] = useState(false);
  const said = useRef<HTMLParagraphElement>(null);
  // The button is gone, so the focus goes to what it did.
  useEffect(() => {
    if (gone) said.current?.focus();
  }, [gone]);

  if (gone)
    return (
      <p className="mine-keys" ref={said} tabIndex={-1}>
        All your API keys are revoked. They do not work any more.
      </p>
    );
  if (keys.count === 0) return null;
  const [what, them] = keys.count === null ? ["If you made API keys, they keep", "them"] : keys.count === 1 ? ["Your API key keeps", "it"] : [`Your ${many(keys.count, "API key")} keep`, "them"];
  return (
    <div className="mine-keys">
      <p>
        <b>{what} working.</b> Did somebody else use your account or your device? Then revoke {them} too. Every program that uses {them} stops at once.
      </p>
      <button
        type="button"
        className="btn small"
        aria-disabled={busy}
        onClick={async () => {
          if (await run("keys", "revoke", keys.revokeAll)) setGone(true);
        }}
      >
        {keys.count === 1 ? "Revoke the key" : "Revoke all keys"}
      </button>
    </div>
  );
}
