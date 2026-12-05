/**
 * Numeric helpers shared by the genre scorers. Every genre ends with finalize(), which
 * clamps to 0-100, rounds, and maps non-finite values to 0, so no genre can emit NaN.
 */

import { basename } from "../files";
import type { RepoData, RepoFile } from "../types";

export const DAY_MS = 86_400_000;

/** Days from an ISO timestamp to now, floored at 0; null when the timestamp is missing or invalid. */
export function daysSince(iso: string | null | undefined, nowMs: number): number | null {
  if (iso === null || iso === undefined) return null;
  const t = Date.parse(iso);
  if (Number.isFinite(t) === false) return null;
  return Math.max(0, (nowMs - t) / DAY_MS);
}

/** Repo age in days, at least 1 so per-day rates never divide by zero. */
export function repoAgeDays(data: RepoData, nowMs: number): number {
  return Math.max(1, daysSince(data.createdAt, nowMs) ?? 1);
}

/**
 * Piecewise-linear interpolation over [x, y] points sorted by x. Values outside the range
 * clamp to the first or last y.
 */
export function interpolate(x: number, points: [number, number][]): number {
  if (Number.isFinite(x) === false || points.length === 0) return 0;
  if (x <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i];
    if (x <= x1) {
      const [x0, y0] = points[i - 1];
      const t = x1 === x0 ? 1 : (x - x0) / (x1 - x0);
      return y0 + t * (y1 - y0);
    }
  }
  return points[points.length - 1][1];
}

/**
 * Weighted mean of sub-scores. Null sub-scores (signal not measurable for this repo) are
 * dropped and the remaining weights renormalized; when every part is null, returns fallback.
 */
export function weighted(parts: [number | null, number][], fallback: number): number {
  let sum = 0;
  let weight = 0;
  for (const [value, w] of parts) {
    if (value === null || Number.isFinite(value) === false) continue;
    sum += value * w;
    weight += w;
  }
  return weight === 0 ? fallback : sum / weight;
}

/** Clamp to 0-100 and round. Non-finite input becomes 0. */
export function finalize(x: number): number {
  if (Number.isFinite(x) === false) return 0;
  return Math.round(Math.min(100, Math.max(0, x)));
}

export function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 0 ? (s[mid - 1] + s[mid]) / 2 : s[mid];
}

export function boolScore(present: boolean): number {
  return present ? 100 : 0;
}

/** True when any file's lowercased basename is in names and its directory is one of dirs ("" is root). */
export function hasFileIn(files: RepoFile[], names: string[], dirs: string[]): boolean {
  const nameSet = new Set(names.map((n) => n.toLowerCase()));
  const dirSet = new Set(dirs.map((d) => d.toLowerCase()));
  return files.some((f) => {
    const slash = f.path.lastIndexOf("/");
    const dir = slash === -1 ? "" : f.path.slice(0, slash).toLowerCase();
    return dirSet.has(dir) && nameSet.has(basename(f.path).toLowerCase());
  });
}

/** True when any path segment (directory) equals one of the names. */
export function hasDirSegment(files: RepoFile[], names: string[], topLevelOnly = false): boolean {
  const set = new Set(names.map((n) => n.toLowerCase()));
  return files.some((f) => {
    const segs = f.path.toLowerCase().split("/");
    const limit = topLevelOnly ? Math.min(1, segs.length - 1) : segs.length - 1;
    for (let i = 0; i < limit; i++) if (set.has(segs[i])) return true;
    return false;
  });
}

/** Major-version distance; for two 0.x versions the minor number acts as the major. */
export function majorLag(declaredMajor: number | null, declaredMinor: number | null, latestMajor: number | null, latestMinor: number | null): number | null {
  if (declaredMajor === null || latestMajor === null) return null;
  if (declaredMajor === 0 && latestMajor === 0) {
    if (declaredMinor === null || latestMinor === null) return null;
    return Math.max(0, latestMinor - declaredMinor);
  }
  return Math.max(0, latestMajor - declaredMajor);
}
