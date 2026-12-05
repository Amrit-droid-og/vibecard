/**
 * In-process caches. Per-instance only: there is no database. The edge cache in front of
 * /api/card (s-maxage=3600) is what makes cards cheap across instances.
 */

interface Entry<V> {
  value: V;
  storedAt: number;
}

/** Small LRU with a time-to-live. Map iteration order gives recency for free. */
export class LruCache<V> {
  private readonly map = new Map<string, Entry<V>>();
  constructor(
    private readonly maxEntries: number,
    private readonly ttlMs: number,
  ) {}

  get(key: string, now: number = Date.now()): V | undefined {
    const hit = this.map.get(key);
    if (hit === undefined) return undefined;
    if (now - hit.storedAt > this.ttlMs) {
      this.map.delete(key);
      return undefined;
    }
    this.map.delete(key);
    this.map.set(key, hit);
    return hit.value;
  }

  /** Returns the entry even when expired, for ETag revalidation. */
  peek(key: string): Entry<V> | undefined {
    return this.map.get(key);
  }

  set(key: string, value: V, now: number = Date.now()): void {
    this.map.delete(key);
    this.map.set(key, { value, storedAt: now });
    while (this.map.size > this.maxEntries) {
      const oldest = this.map.keys().next().value;
      if (oldest === undefined) break;
      this.map.delete(oldest);
    }
  }

  delete(key: string): void {
    this.map.delete(key);
  }

  clear(): void {
    this.map.clear();
  }
}

export interface CachedHttpResponse {
  status: number;
  etag: string | null;
  body: string;
  headers: Record<string, string>;
}

/** Responses keyed by URL, kept with their ETag for conditional revalidation. */
const httpCache = new LruCache<CachedHttpResponse>(2000, 24 * 60 * 60 * 1000);

export interface ConditionalFetchOptions {
  headers?: Record<string, string>;
  /** Serve from cache without revalidating while younger than this. */
  freshMs?: number;
  /** Called with the live response before the body is read (used for rate limit headers). */
  onResponse?: (res: Response) => void;
  timeoutMs?: number;
}

const HEADERS_KEPT = ["x-ratelimit-limit", "x-ratelimit-remaining", "x-ratelimit-reset", "x-ratelimit-resource"];

/**
 * GET with ETag caching: sends If-None-Match when a cached copy exists and reuses the
 * cached body on 304. Only 200 responses are stored.
 */
export async function conditionalGet(url: string, opts: ConditionalFetchOptions = {}): Promise<CachedHttpResponse> {
  const now = Date.now();
  const cached = httpCache.peek(url);
  const freshMs = opts.freshMs ?? 5 * 60 * 1000;
  if (cached && now - cached.storedAt < freshMs) {
    return cached.value;
  }
  const headers: Record<string, string> = { ...(opts.headers ?? {}) };
  if (cached && cached.value.etag) {
    headers["If-None-Match"] = cached.value.etag;
  }
  const res = await fetch(url, {
    headers,
    cache: "no-store",
    signal: AbortSignal.timeout(opts.timeoutMs ?? 15000),
  });
  opts.onResponse?.(res);
  if (res.status === 304 && cached) {
    httpCache.set(url, cached.value, now);
    return cached.value;
  }
  const body = await res.text();
  const kept: Record<string, string> = {};
  for (const name of HEADERS_KEPT) {
    const v = res.headers.get(name);
    if (v !== null) kept[name] = v;
  }
  const out: CachedHttpResponse = { status: res.status, etag: res.headers.get("etag"), body, headers: kept };
  if (res.status === 200) {
    httpCache.set(url, out, now);
  }
  return out;
}

/** Collapses concurrent calls for the same key into one promise. */
export function singleFlight<T>(map: Map<string, Promise<T>>, key: string, run: () => Promise<T>): Promise<T> {
  const existing = map.get(key);
  if (existing) return existing;
  const p = run().finally(() => map.delete(key));
  map.set(key, p);
  return p;
}

export function clearHttpCache(): void {
  httpCache.clear();
}
