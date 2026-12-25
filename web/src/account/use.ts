import { useCallback, useEffect, useRef, useState } from "react";
import { account, passkeysWork, type Me } from "./api";
import { trouble, type Doing, type Trouble } from "./words";

/** One action at a time: which one runs, and what went wrong with the last one. */
export function useTask() {
  const [busy, setBusy] = useState<string | null>(null);
  const [wrong, setWrong] = useState<Trouble | null>(null);
  const on = useRef(false);
  const run = useCallback(async (name: string, doing: Doing, work: () => Promise<unknown>): Promise<boolean> => {
    if (on.current) return false;
    on.current = true;
    setBusy(name);
    setWrong(null);
    try {
      await work();
      return true;
    } catch (e) {
      setWrong(trouble(e, doing));
      return false;
    } finally {
      on.current = false;
      setBusy(null);
    }
  }, []);
  return { busy, wrong, run, clear: () => setWrong(null) };
}

/** Who is here. `null` while we ask. */
export function useMe() {
  const [me, setMe] = useState<Me | null>(null);
  const [lost, setLost] = useState<Trouble | null>(null);
  const ask = useCallback(() => {
    setLost(null);
    account.me().then(setMe, (e) => setLost(trouble(e, "load")));
  }, []);
  useEffect(ask, [ask]);
  return { me, setMe, lost, ask };
}

/** A browser with no passkeys gets another road at once, not an error after a tap. */
export const canSave = passkeysWork;
