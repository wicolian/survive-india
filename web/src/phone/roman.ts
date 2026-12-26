import { useEffect, useState } from "react";
import type { Lang } from "./tongues";
import wasm from "../../../packages/strict-ear/wasm/ear_bg.wasm?url";

type Roman = (text: string, lang: Lang) => string;
let loading: Promise<Roman> | null = null;

/** Our own ear, in the browser. A call has no server of ours in the middle that could spell the lines. */
const load = () =>
  (loading ??= import("../../../packages/strict-ear/wasm/ear.js").then(async (ear) => {
    await ear.default({ module_or_path: wasm });
    return (text: string, lang: Lang) => ear.roman(text, lang);
  }));

/** A line in Latin letters. Empty until the ear is here. */
export function useRoman(): Roman {
  const [roman, setRoman] = useState<Roman>(() => () => "");
  useEffect(() => {
    let gone = false;
    load().then(
      (r) => !gone && setRoman(() => r),
      () => (loading = null),
    );
    return () => void (gone = true);
  }, []);
  return roman;
}
