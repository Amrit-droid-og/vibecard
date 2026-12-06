/**
 * Typed errors and the plain strings the UI renders for them.
 * Copy here is user-visible: plain sentences, no exclamation marks.
 */

export const MESSAGES = {
  notFound: "Repo not found.",
  invalidInput: "Enter a public GitHub repo URL, for example github.com/vercel/next.js.",
  missingToken: "The server has no GitHub token configured.",
  badToken: "GitHub rejected the server token.",
  upstream: "GitHub request failed, try again later.",
  internal: "Could not score this repo.",
  network: "Could not reach the server, try again.",
  render: "Could not render the card.",
  verificationFailed: "Verification failed.",
  misconfigured: "Server misconfigured",
  crossOrigin: "Requests must come from this site.",
  tooLarge: "Request body too large.",
} as const;

/** Body for the per-IP limit on /api/score. */
export function ipRateLimitMessage(retryAfterMs: number): string {
  const minutes = Math.max(1, Math.ceil(retryAfterMs / 60000));
  return `Rate limit reached, try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`;
}

/** Formats the rate limit message for a reset time in epoch milliseconds. */
export function rateLimitMessage(resetAtMs: number, nowMs: number = Date.now()): string {
  const minutes = Math.max(1, Math.ceil((resetAtMs - nowMs) / 60000));
  const unit = minutes === 1 ? "minute" : "minutes";
  return `GitHub rate limit reached, try again in ${minutes} ${unit}.`;
}

export class AppError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "AppError";
    this.status = status;
  }
  /** The string shown to the user. */
  userMessage(): string {
    return this.message;
  }
}

/** Missing or private repo. GitHub reports both as not found. */
export class NotFoundError extends AppError {
  constructor() {
    super(MESSAGES.notFound, 404);
    this.name = "NotFoundError";
  }
}

/** Raised before a call when remaining quota is under 10 percent, or when GitHub refuses one. */
export class RateLimitError extends AppError {
  readonly resetAtMs: number;
  constructor(resetAtMs: number) {
    super("rate limited", 429);
    this.name = "RateLimitError";
    this.resetAtMs = resetAtMs;
  }
  userMessage(): string {
    return rateLimitMessage(this.resetAtMs);
  }
}

export class InvalidInputError extends AppError {
  constructor() {
    super(MESSAGES.invalidInput, 400);
    this.name = "InvalidInputError";
  }
}

export class ConfigError extends AppError {
  constructor(message: string = MESSAGES.missingToken) {
    super(message, 500);
    this.name = "ConfigError";
  }
}

export class UpstreamError extends AppError {
  constructor() {
    super(MESSAGES.upstream, 502);
    this.name = "UpstreamError";
  }
}

/**
 * The batched GraphQL query did not answer (5xx, timeout, node limit). Callers that have a
 * REST fallback catch it; anywhere else it reads as a plain upstream failure.
 */
export class GraphqlUnavailableError extends UpstreamError {
  readonly reason: string;
  constructor(reason: string) {
    super();
    this.name = "GraphqlUnavailableError";
    this.reason = reason;
  }
}

/** Per-IP limit on cold loads (repos not yet cached today). */
export class IpLimitError extends AppError {
  readonly retryAfterMs: number;
  constructor(retryAfterMs: number) {
    super("ip limited", 429);
    this.name = "IpLimitError";
    this.retryAfterMs = retryAfterMs;
  }
  userMessage(): string {
    return ipRateLimitMessage(this.retryAfterMs);
  }
}

/** Maps any thrown value to a status code and a plain user message. */
export function toUserError(err: unknown): { status: number; message: string; retryAfterSec?: number } {
  if (err instanceof RateLimitError) {
    const retryAfterSec = Math.max(1, Math.ceil((err.resetAtMs - Date.now()) / 1000));
    return { status: err.status, message: err.userMessage(), retryAfterSec };
  }
  if (err instanceof IpLimitError) {
    return { status: 429, message: err.userMessage(), retryAfterSec: Math.max(1, Math.ceil(err.retryAfterMs / 1000)) };
  }
  if (err instanceof AppError) {
    return { status: err.status, message: err.userMessage() };
  }
  return { status: 500, message: MESSAGES.internal };
}
