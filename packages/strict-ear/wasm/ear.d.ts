/* tslint:disable */
/* eslint-disable */

/**
 * The written syllables of a text, as a list of strings.
 */
export function aksharas(text: string, code: string): string;

/**
 * Every listen behind the report. Takes a `Plan`, a list of `ProbeResult` with `"failed": true` as in [`report`], and the
 * length of the clip in seconds. Gives a list of `Listen`.
 */
export function listens(plan: string, heard: string, seconds: number): string;

/**
 * The listens to run now. Takes a `Plan` and a list of `ProbeResult`, gives a list of `Probe`. Empty means done.
 */
export function next(plan: string, heard: string): string;

/**
 * What the whole line alone wrote for each word. Takes a `Plan` and a list of `ProbeResult`, gives a list of strings,
 * with null for a word that is not in the line.
 */
export function plain_words(plan: string, heard: string): string;

/**
 * The plan for a line. Gives a `Plan`.
 */
export function plan(meant: string, code: string): string;

/**
 * Meant against heard. Takes a `Plan` and a list of `ProbeResult`, gives a `Report`.
 *
 * A listen that failed comes back with an empty text and `"failed": true`. A word that lost all of its close listens
 * is then in doubt.
 */
export function report(plan: string, heard: string): string;

/**
 * The near words of one word. Gives a list of `Rival`, the most likely slip first.
 */
export function rivals(word: string, code: string): string;

/**
 * The text in Roman letters. Plain text, not JSON.
 */
export function roman(text: string, code: string): string;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly aksharas: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly listens: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly next: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly plain_words: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly plan: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly report: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly rivals: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly roman: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_add_to_stack_pointer: (a: number) => number;
    readonly __wbindgen_export: (a: number, b: number) => number;
    readonly __wbindgen_export2: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_export3: (a: number, b: number, c: number) => void;
    readonly __wbindgen_export4: (a: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
