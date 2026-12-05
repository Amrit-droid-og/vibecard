/**
 * Side-by-side comparison of two cards. Pure, so the page and the tests share it. The
 * page computes both cards on the server through lib/card-data.ts; nothing here fetches.
 */

import type { GenreId, ScoreResult } from "./types";

export interface CompareRow {
  id: GenreId;
  label: string;
  short: string;
  a: number;
  b: number;
  /** b minus a. */
  delta: number;
  evidenceA: string;
  evidenceB: string;
  notScoredA: boolean;
  notScoredB: boolean;
  /** Chaos factor is reported as-is: a higher score is not better, so no side leads on it. */
  neutral: boolean;
}

export interface Comparison {
  rows: CompareRow[];
  /** b overall minus a overall. */
  overallDelta: number;
  /** Genres (chaos factor excluded) where each side scores higher. */
  aLeads: number;
  bLeads: number;
  /** The scored genre with the widest gap, or null when every genre ties. */
  widest: CompareRow | null;
}

export function compareCards(a: ScoreResult, b: ScoreResult): Comparison {
  const byId = new Map(b.genres.map((g) => [g.id, g]));
  const rows: CompareRow[] = a.genres.map((ga) => {
    const gb = byId.get(ga.id);
    const bScore = gb ? gb.score : 50;
    return {
      id: ga.id,
      label: ga.label,
      short: ga.short,
      a: ga.score,
      b: bScore,
      delta: bScore - ga.score,
      evidenceA: ga.evidence,
      evidenceB: gb ? gb.evidence : "",
      notScoredA: a.notScored.includes(ga.id),
      notScoredB: b.notScored.includes(ga.id),
      neutral: ga.id === "chaos-factor",
    };
  });
  const ranked = rows.filter((r) => r.neutral === false && r.notScoredA === false && r.notScoredB === false);
  let widest: CompareRow | null = null;
  for (const r of ranked) if (r.delta !== 0 && (widest === null || Math.abs(r.delta) > Math.abs(widest.delta))) widest = r;
  return {
    rows,
    overallDelta: b.overall - a.overall,
    aLeads: ranked.filter((r) => r.delta < 0).length,
    bLeads: ranked.filter((r) => r.delta > 0).length,
    widest,
  };
}

/** "+12", "-5" or "0". */
export function formatDelta(d: number): string {
  return d > 0 ? `+${d}` : String(d);
}

/** One plain sentence summing up the comparison. */
export function compareSummary(a: ScoreResult, b: ScoreResult, c: Comparison): string {
  const lead =
    c.overallDelta === 0
      ? `${a.fullName} and ${b.fullName} tie at ${a.overall} overall.`
      : `${c.overallDelta > 0 ? b.fullName : a.fullName} leads by ${Math.abs(c.overallDelta)} overall.`;
  const ranked = c.rows.filter((r) => r.neutral === false).length;
  const genres = `${a.fullName} is ahead in ${c.aLeads} of ${ranked} genres, ${b.fullName} in ${c.bLeads}.`;
  const widest = c.widest ? ` The widest gap is ${c.widest.label.toLowerCase()}, ${Math.abs(c.widest.delta)} points.` : "";
  return `${lead} ${genres}${widest}`;
}

/** The ranked genres with the widest gaps, widest first; ties and not-scored genres left out. */
export function topGaps(c: Comparison, n = 3): CompareRow[] {
  return c.rows
    .filter((r) => r.neutral === false && r.notScoredA === false && r.notScoredB === false && r.delta !== 0)
    .sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta) || x.label.localeCompare(y.label))
    .slice(0, n);
}

/** One plain line per gap: which repo leads and by how much. */
export function gapLine(a: ScoreResult, b: ScoreResult, r: CompareRow): string {
  const leader = r.delta > 0 ? b.fullName : a.fullName;
  return `${r.label}: ${leader} leads by ${Math.abs(r.delta)}`;
}
