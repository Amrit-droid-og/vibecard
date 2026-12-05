/**
 * Runs all 12 genres against normalized RepoData. Pure: the same data and reference time
 * always produce the same ScoreResult. The overall score is the mean of genres 1 through
 * 11; chaos factor is reported separately and never averaged in.
 */

import { UNAVAILABLE_ARCHETYPE, UNAVAILABLE_VERDICT, pickArchetype } from "../archetype";
import type { GenreId, GenreScore, RepoData, ScoreResult } from "../types";
import { scoreAbandonmentRisk } from "./abandonment-risk";
import { scoreChaosFactor } from "./chaos-factor";
import { scoreCodeAesthetics } from "./code-aesthetics";
import { scoreCommunityPulse } from "./community-pulse";
import { scoreDocGospel } from "./doc-gospel";
import { scoreHeat } from "./heat";
import { scoreHypeCycle } from "./hype-cycle";
import { scoreMaintainability } from "./maintainability";
import { scorePatternOriginality } from "./pattern-originality";
import { scoreSecurityPosture } from "./security-posture";
import { scoreTestSignal } from "./test-signal";
import { scoreToolingCurrency } from "./tooling-currency";
import type { GenreResult } from "./evidence";
import { DAY_MS } from "./signals";

export interface GenreDefinition {
  id: GenreId;
  label: string;
  short: string;
  /** Score and evidence line. */
  evaluate: (data: RepoData, nowMs: number) => GenreResult;
  /** Score only. */
  score: (data: RepoData, nowMs: number) => number;
}

type Evaluate = (data: RepoData, nowMs: number) => GenreResult;

function genre(id: GenreId, label: string, short: string, evaluate: Evaluate): GenreDefinition {
  return { id, label, short, evaluate, score: (d, n) => evaluate(d, n).score };
}

/** Canonical genre order. Index 11 (chaos factor) is excluded from the overall mean. */
export const GENRES: GenreDefinition[] = [
  genre("heat", "Heat", "Heat", scoreHeat),
  genre("pattern-originality", "Pattern originality", "Originality", (d) => scorePatternOriginality(d)),
  genre("security-posture", "Security posture", "Security", scoreSecurityPosture),
  genre("doc-gospel", "Doc gospel", "Docs", (d) => scoreDocGospel(d)),
  genre("test-signal", "Test signal", "Tests", (d) => scoreTestSignal(d)),
  genre("community-pulse", "Community pulse", "Community", (d) => scoreCommunityPulse(d)),
  genre("abandonment-risk", "Abandonment risk", "Upkeep", scoreAbandonmentRisk),
  genre("code-aesthetics", "Code aesthetics", "Aesthetics", (d) => scoreCodeAesthetics(d)),
  genre("tooling-currency", "Tooling currency", "Tooling", scoreToolingCurrency),
  genre("hype-cycle", "Hype cycle", "Hype", scoreHypeCycle),
  genre("maintainability", "Maintainability", "Maintainability", (d) => scoreMaintainability(d)),
  genre("chaos-factor", "Chaos factor", "Chaos", (d) => scoreChaosFactor(d)),
];

/** UTC midnight of the given instant: the reference time for a day's worth of cards. */
export function startOfUtcDay(ms: number): number {
  return Math.floor(ms / DAY_MS) * DAY_MS;
}

/** Mean of the 11 averaged genres, rounded. */
export function overallScore(genres: GenreScore[]): number {
  const core = genres.filter((g) => g.id !== "chaos-factor");
  if (core.length === 0) return 0;
  return Math.round(core.reduce((a, g) => a + g.score, 0) / core.length);
}

/** Score given to a genre whose input failed. */
export const NOT_SCORED = 50;

/** Evidence line for a genre that could not be scored. */
export const NOT_SCORED_EVIDENCE = "Not scored: its source data could not be fetched";
/** Evidence line for every genre when GitHub could not be read at all. */
export const UNAVAILABLE_EVIDENCE = "Not scored: GitHub could not be read";

/**
 * Scores every genre and derives overall, archetype and verdict. Genres listed in
 * data.notScored score NOT_SCORED and are left out of the archetype pick, so a placeholder
 * 50 can never become the highest or lowest genre. When data.unavailable is set (GitHub
 * could not be read at all) every genre is NOT_SCORED and the verdict says so plainly.
 */
export function scoreRepo(data: RepoData, asOfMs: number): ScoreResult {
  if (data.unavailable) {
    const genres: GenreScore[] = GENRES.map((g) => ({ id: g.id, label: g.label, short: g.short, score: NOT_SCORED, evidence: UNAVAILABLE_EVIDENCE }));
    return {
      owner: data.owner,
      repo: data.name,
      fullName: data.fullName,
      genres,
      overall: NOT_SCORED,
      chaos: NOT_SCORED,
      archetype: UNAVAILABLE_ARCHETYPE,
      verdict: UNAVAILABLE_VERDICT,
      asOf: new Date(asOfMs).toISOString(),
      degraded: [...new Set(data.degraded ?? [])],
      notScored: GENRES.map((g) => g.id),
      unavailable: true,
    };
  }
  const unavailable = new Set(data.notScored ?? []);
  const genres: GenreScore[] = GENRES.map((g) => {
    const r = unavailable.has(g.id) ? { score: NOT_SCORED, evidence: NOT_SCORED_EVIDENCE } : g.evaluate(data, asOfMs);
    return { id: g.id, label: g.label, short: g.short, score: r.score, evidence: r.evidence };
  });
  const chaos = genres.find((g) => g.id === "chaos-factor")?.score ?? 0;
  const notScored = GENRES.map((g) => g.id).filter((id) => unavailable.has(id));
  const scored = genres.filter((g) => unavailable.has(g.id) === false && g.id !== "chaos-factor");
  const { archetype, verdict } =
    scored.length > 0 ? pickArchetype(scored) : { archetype: UNAVAILABLE_ARCHETYPE, verdict: UNAVAILABLE_VERDICT };
  return {
    owner: data.owner,
    repo: data.name,
    fullName: data.fullName,
    genres,
    overall: overallScore(genres),
    chaos,
    archetype,
    verdict,
    asOf: new Date(asOfMs).toISOString(),
    degraded: [...new Set(data.degraded ?? [])],
    notScored,
    unavailable: false,
  };
}
