/// <reference types="vite/client" />
interface ImportMetaEnv {
  /** "mock" for the canned street. Empty for the real server. */
  readonly VITE_TRANSPORT?: string;
  /** The address of the server, when it is not the same as the page. */
  readonly VITE_API?: string;
}

/** From lab/human/languages.json, see scripts/one-word.mjs. */
declare const __ONE_WORD_PROVEN__: string[];
