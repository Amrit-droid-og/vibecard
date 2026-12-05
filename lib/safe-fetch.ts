/**
 * Fetch wrapper for hosts outside the GitHub API (deps.dev, raw.githubusercontent.com, the
 * avatar CDN, Turnstile) and for the GitHub GraphQL call, which needs a hard timeout so a
 * slow repo can fall back to REST. It never throws: callers get ok:false with a short
 * plain reason such as "deps.dev timeout" or "avatar 404" and degrade instead of failing
 * the card. Response bodies are never logged.
 */

export type FetchResult<T> = { ok: true; data: T } | { ok: false; reason: string };

export interface SafeFetchOptions {
  /** Per-attempt timeout. Default 2500ms. */
  timeoutMs?: number;
  method?: "GET" | "POST";
  headers?: Record<string, string>;
  body?: string | URLSearchParams;
  /** Overrides the host label in failure reasons (used when a base URL is overridden). */
  label?: string;
  /** Extra attempts on 5xx, timeout or network error. Default 1; 4xx is never retried. */
  retries?: number;
  /** Sees every live response before its body is read (status, rate limit headers). */
  onResponse?: (res: Response) => void;
}

export const DEFAULT_TIMEOUT_MS = 2500;

const HOST_LABELS: Record<string, string> = {
  "api.deps.dev": "deps.dev",
  "raw.githubusercontent.com": "raw.githubusercontent",
  "avatars.githubusercontent.com": "avatar",
  "challenges.cloudflare.com": "turnstile",
};

/** Short label for a URL's host, used as the first word of every failure reason. */
export function hostLabel(url: string): string {
  try {
    const host = new URL(url).hostname;
    if (HOST_LABELS[host]) return HOST_LABELS[host];
    if (host.endsWith(".githubusercontent.com") && host.startsWith("avatars")) return "avatar";
    return host;
  } catch {
    return "fetch";
  }
}

type Attempt = { kind: "ok"; bytes: Uint8Array } | { kind: "retry"; reason: string } | { kind: "fail"; reason: string };

function isTimeout(err: unknown): boolean {
  const name = (err as { name?: string } | null)?.name;
  return name === "TimeoutError" || name === "AbortError";
}

async function attempt(url: string, label: string, opts: SafeFetchOptions): Promise<Attempt> {
  try {
    const res = await fetch(url, {
      method: opts.method ?? "GET",
      headers: opts.headers,
      body: opts.body,
      cache: "no-store",
      redirect: "follow",
      signal: AbortSignal.timeout(opts.timeoutMs ?? DEFAULT_TIMEOUT_MS),
    });
    opts.onResponse?.(res);
    if (res.status >= 500) {
      await res.body?.cancel().catch(() => undefined);
      return { kind: "retry", reason: `${label} ${res.status}` };
    }
    if (res.status >= 400) {
      await res.body?.cancel().catch(() => undefined);
      return { kind: "fail", reason: `${label} ${res.status}` };
    }
    return { kind: "ok", bytes: new Uint8Array(await res.arrayBuffer()) };
  } catch (err) {
    if (isTimeout(err)) return { kind: "retry", reason: `${label} timeout` };
    return { kind: "retry", reason: `${label} unreachable` };
  }
}

/** Raw bytes. One retry (by default) on 5xx, timeout or network error; no retry on 4xx. */
export async function safeFetchBytes(url: string, opts: SafeFetchOptions = {}): Promise<FetchResult<Uint8Array>> {
  const label = opts.label ?? hostLabel(url);
  let last: Attempt = await attempt(url, label, opts);
  for (let i = 0; i < (opts.retries ?? 1) && last.kind === "retry"; i++) last = await attempt(url, label, opts);
  if (last.kind === "ok") return { ok: true, data: last.bytes };
  return { ok: false, reason: last.reason };
}

/** Parsed JSON, with the same retry rules as safeFetchBytes. */
export async function safeFetchJson<T>(url: string, opts: SafeFetchOptions = {}): Promise<FetchResult<T>> {
  const res = await safeFetchBytes(url, opts);
  if (res.ok === false) return res;
  try {
    return { ok: true, data: JSON.parse(new TextDecoder().decode(res.data)) as T };
  } catch {
    return { ok: false, reason: `${opts.label ?? hostLabel(url)} bad json` };
  }
}

/** Decoded UTF-8 text, with the same retry rules as safeFetchBytes. */
export async function safeFetchText(url: string, opts: SafeFetchOptions = {}): Promise<FetchResult<string>> {
  const res = await safeFetchBytes(url, opts);
  if (res.ok === false) return res;
  return { ok: true, data: new TextDecoder().decode(res.data) };
}
