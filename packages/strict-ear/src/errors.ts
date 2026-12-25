/**
 * What went wrong.
 *
 * - `audio`: the clip cannot be read, is silent, or is too short or too long.
 * - `input`: something else in the call is wrong.
 * - `key`: the Sarvam key is missing or wrong.
 * - `credit`: the Sarvam wallet is empty.
 * - `budget`: the ear endpoint has used its money for today.
 * - `busy`: too many requests. Try again after `retryAfter` seconds.
 * - `timeout`: no answer in time.
 * - `network`: the request did not get through.
 * - `server`: the other side had a fault.
 */
export type EarErrorCode = "audio" | "input" | "key" | "credit" | "budget" | "busy" | "timeout" | "network" | "server";

export class EarError extends Error {
  override readonly name = "EarError";
  readonly code: EarErrorCode;
  /** The HTTP status, when there was an answer. */
  readonly status: number | undefined;
  /** Seconds to wait before the next try, when the other side said so. */
  readonly retryAfter: number | undefined;

  constructor(code: EarErrorCode, message: string, more: { status?: number | undefined; retryAfter?: number | undefined; cause?: unknown } = {}) {
    super(message, more.cause === undefined ? undefined : { cause: more.cause });
    this.code = code;
    this.status = more.status;
    this.retryAfter = more.retryAfter;
  }
}
