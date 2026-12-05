/**
 * Sliding-window request limiter keyed by a hashed client IP. In-memory only: the raw IP is
 * never stored, and entries are swept on an interval so the map cannot grow without bound.
 */

import { createHash, randomBytes } from "node:crypto";

export interface LimitDecision {
  allowed: boolean;
  /** Milliseconds until the oldest request in the window expires (0 when allowed). */
  retryAfterMs: number;
}

export class SlidingWindowLimiter {
  private readonly hits = new Map<string, number[]>();
  private readonly salt = randomBytes(16).toString("hex");
  private readonly timer: ReturnType<typeof setInterval>;

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
    cleanupMs: number = 10 * 60 * 1000,
  ) {
    this.timer = setInterval(() => this.sweep(), cleanupMs);
    // Never keep a process alive just for the sweep.
    if (typeof this.timer === "object" && "unref" in this.timer) this.timer.unref();
  }

  /** Hash of the IP with a per-process salt; the IP itself is not kept. */
  keyFor(ip: string): string {
    return createHash("sha256").update(`${this.salt}:${ip}`).digest("hex").slice(0, 24);
  }

  /** Records one request for the IP and decides whether it is allowed. */
  check(ip: string, now: number = Date.now()): LimitDecision {
    const key = this.keyFor(ip);
    const recent = (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs);
    if (recent.length >= this.limit) {
      this.hits.set(key, recent);
      return { allowed: false, retryAfterMs: Math.max(1000, recent[0] + this.windowMs - now) };
    }
    recent.push(now);
    this.hits.set(key, recent);
    return { allowed: true, retryAfterMs: 0 };
  }

  /** Drops keys whose every request has left the window. */
  sweep(now: number = Date.now()): void {
    for (const [key, times] of this.hits) {
      const recent = times.filter((t) => now - t < this.windowMs);
      if (recent.length === 0) this.hits.delete(key);
      else this.hits.set(key, recent);
    }
  }

  size(): number {
    return this.hits.size;
  }

  reset(): void {
    this.hits.clear();
  }
}

/**
 * Client IP for rate limiting. x-forwarded-for is trusted only on Vercel, whose edge
 * overwrites it; anywhere else a caller could forge a fresh value per request. Off Vercel
 * the key is x-real-ip (set by a fronting proxy), and with neither header every request
 * shares the constant "unknown" bucket, so a caller cannot look unique by omitting headers.
 */
export function clientIp(headers: Headers, env: NodeJS.ProcessEnv = process.env): string {
  if (env.VERCEL) {
    const first = (headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim();
    if (first && first.length > 0) return first;
  }
  const real = (headers.get("x-real-ip") ?? "").trim();
  return real.length > 0 ? real : "unknown";
}
