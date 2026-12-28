/// <reference types="vite/client" />
interface ImportMetaEnv {
  /** "mock" for the canned street. Empty for the real server. */
  readonly VITE_TRANSPORT?: string;
  /** The address of the server, when it is not the same as the page. */
  readonly VITE_API?: string;
}

/** From lab/human/languages.json, see scripts/one-word.mjs. */
declare const __ONE_WORD_PROVEN__: string[];
/** From src/site/literal/lines.json, see scripts/dares.mjs. The keys are scenes. */
declare const __DARES__: Record<string, number>;
