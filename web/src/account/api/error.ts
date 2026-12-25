import type { Reason } from "./types";

/** Each call of this folder fails with this error. Choose the screen by `reason`. `message` is English and safe to show. */
export class AccountError extends Error {
  override name = "AccountError";
  readonly reason: Reason;
  /** Seconds. */
  readonly retryAfter?: number;
  /** For a developer. Do not show it. */
  readonly detail?: string;

  constructor(reason: Reason, message: string, more: { retryAfter?: number; detail?: string } = {}) {
    super(message);
    this.reason = reason;
    this.retryAfter = more.retryAfter;
    this.detail = more.detail;
  }
}
