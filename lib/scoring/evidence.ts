/**
 * Evidence strings: one short factual line per genre saying what drove its score. They are
 * user-visible, so they follow the copy rules: sentence case, no exclamation marks, no
 * dashes, plain wording, and under 70 characters.
 */

/** Longest evidence line, in characters. */
export const EVIDENCE_MAX = 69;

/** What every genre scorer returns. */
export interface GenreResult {
  /** Integer 0-100. */
  score: number;
  /** Sentence case, at most EVIDENCE_MAX characters. */
  evidence: string;
}

/**
 * Joins the non-empty parts with commas, capitalizes the first letter, and keeps whole
 * parts only: when the line would pass EVIDENCE_MAX it stops after the last part that fits.
 * A first part that is too long on its own is cut at a word boundary.
 */
export function evidence(parts: (string | null | false | undefined)[]): string {
  const clean = parts.filter((p): p is string => typeof p === "string" && p.trim().length > 0).map((p) => p.trim());
  if (clean.length === 0) return "No signals to measure";
  let line = clean[0];
  if (line.length > EVIDENCE_MAX) {
    const cut = line.slice(0, EVIDENCE_MAX + 1);
    line = cut.slice(0, Math.max(1, cut.lastIndexOf(" "))).trimEnd();
  }
  for (const part of clean.slice(1)) {
    const next = `${line}, ${part}`;
    if (next.length > EVIDENCE_MAX) break;
    line = next;
  }
  return line.charAt(0).toUpperCase() + line.slice(1);
}

/** 950, 1.2k, 34k, 1.3M. */
export function formatCount(n: number): string {
  const v = Math.max(0, Math.round(n));
  if (v < 1000) return String(v);
  if (v < 10_000) return `${(v / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  if (v < 1_000_000) return `${Math.round(v / 1000)}k`;
  return `${(v / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
}

/** A span of days in words: 1 day, 12 days, 5 months, 3 years. */
export function formatDays(days: number): string {
  const d = Math.max(0, days);
  if (d < 1.5) return "1 day";
  if (d < 60) return `${Math.round(d)} days`;
  if (d < 730) return `${Math.round(d / 30.4)} months`;
  return `${Math.round(d / 365)} years`;
}

/** How long ago, for a day count: today, 1 day ago, 12 days ago. */
export function formatAgo(days: number): string {
  return days < 1 ? "today" : `${formatDays(days)} ago`;
}

/** A span of hours in words: 3 hours, 2 days, 4 months. */
export function formatHours(hours: number): string {
  const h = Math.max(0, hours);
  if (h < 1.5) return "1 hour";
  if (h < 48) return `${Math.round(h)} hours`;
  return formatDays(h / 24);
}

/** "1 file" or "3 files". */
export function plural(n: number, word: string, many = `${word}s`): string {
  return `${formatCount(n)} ${n === 1 ? word : many}`;
}
