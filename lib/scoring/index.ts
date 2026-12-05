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
import { DAY_MS } from "./signals";

export interface GenreDefinition {
  id: GenreId;
  label: string;
  short: string;
  score: (data: RepoData, nowMs: number) => number;
}

/** Canonical genre order. Index 11 (chaos factor) is excluded from the overall mean. */
export const GENRES: GenreDefinition[] = [
  { id: "heat", label: "Heat", short: "Heat", score: scoreHeat },
  { id: "pattern-originality", label: "Pattern originality", short: "Originality", score: (d) => scorePatternOriginality(d) },
  { id: "security-posture", label: "Security posture", short: "Security", score: scoreSecurityPosture },
  { id: "doc-gospel", label: "Doc gospel", short: "Docs", score: (d) => scoreDocGospel(d) },
  { id: "test-signal", label: "Test signal", short: "Tests", score: (d) => scoreTestSignal(d) },
  { id: "community-pulse", label: "Community pulse", short: "Community", score: (d) => scoreCommunityPulse(d) },
  { id: "abandonment-risk", label: "Abandonment risk", short: "Upkeep", score: scoreAbandonmentRisk },
  { id: "code-aesthetics", label: "Code aesthetics", short: "Aesthetics", score: (d) => scoreCodeAesthetics(d) },
  { id: "tooling-currency", label: "Tooling currency", short: "Tooling", score: scoreToolingCurrency },
  { id: "hype-cycle", label: "Hype cycle", short: "Hype", score: scoreHypeCycle },
  { id: "maintainability", label: "Maintainability", short: "Maintainability", score: (d) => scoreMaintainability(d) },
  { id: "chaos-factor", label: "Chaos factor", short: "Chaos", score: (d) => scoreChaosFactor(d) },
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

/**
 * Scores every genre and derives overall, archetype and verdict. Genres listed in
 * data.notScored score NOT_SCORED and are left out of the archetype pick, so a placeholder
 * 50 can never become the highest or lowest genre. When data.unavailable is set (GitHub
 * could not be read at all) every genre is NOT_SCORED and the verdict says so plainly.
 */
export function scoreRepo(data: RepoData, asOfMs: number): ScoreResult {
  if (data.unavailable) {
    const genres: GenreScore[] = GENRES.map((g) => ({ id: g.id, label: g.label, short: g.short, score: NOT_SCORED }));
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
  const genres: GenreScore[] = GENRES.map((g) => ({
    id: g.id,
    label: g.label,
    short: g.short,
    score: unavailable.has(g.id) ? NOT_SCORED : g.score(data, asOfMs),
  }));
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
