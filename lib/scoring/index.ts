/**
 * Runs the 20 standard genres against normalized RepoData. Pure: the same data and
 * reference time always produce the same ScoreResult. The overall score is the mean of the
 * 19 averaged genres; chaos factor is reported separately and never averaged in. The deep
 * pass (lib/byok) adds 12 more genres on top of this result.
 */

import { UNAVAILABLE_ARCHETYPE, UNAVAILABLE_VERDICT, pickArchetype } from "../archetype";
import { GENRE_INFO, STANDARD_GENRE_IDS, type StandardGenreId } from "../genres";
import type { GenreId, GenreScore, RepoData, ScoreResult } from "../types";
import { scoreAbandonmentRisk } from "./abandonment-risk";
import { scoreApiStability } from "./api-stability";
import { scoreChaosFactor } from "./chaos-factor";
import { scoreCiRigor } from "./ci-rigor";
import { scoreCodeAesthetics } from "./code-aesthetics";
import { scoreCommunityPulse } from "./community-pulse";
import { scoreContributorDiversity } from "./contributor-diversity";
import { scoreDependencyHygiene } from "./dependency-hygiene";
import { scoreDocGospel } from "./doc-gospel";
import type { GenreResult } from "./evidence";
import { scoreHeat } from "./heat";
import { scoreHypeCycle } from "./hype-cycle";
import { scoreIssueResponsiveness } from "./issue-responsiveness";
import { scoreLicenseClarity } from "./license-clarity";
import { scoreMaintainability } from "./maintainability";
import { scoreOnboardingClarity } from "./onboarding-clarity";
import { classifyOrigin } from "./origin";
import { scorePatternOriginality } from "./pattern-originality";
import { scoreReleaseDiscipline } from "./release-discipline";
import { scoreSecurityPosture } from "./security-posture";
import { DAY_MS } from "./signals";
import { scoreTestSignal } from "./test-signal";
import { improvementTips } from "./tips";
import { scoreToolingCurrency } from "./tooling-currency";

type Evaluate = (data: RepoData, nowMs: number) => GenreResult;

export interface GenreDefinition {
  id: StandardGenreId;
  label: string;
  short: string;
  pillar: GenreScore["pillar"];
  /** Score and evidence line. */
  evaluate: Evaluate;
  /** Score only. */
  score: (data: RepoData, nowMs: number) => number;
}

const SCORERS: Record<StandardGenreId, Evaluate> = {
  heat: scoreHeat,
  "pattern-originality": (d) => scorePatternOriginality(d),
  "security-posture": scoreSecurityPosture,
  "doc-gospel": (d) => scoreDocGospel(d),
  "test-signal": (d) => scoreTestSignal(d),
  "community-pulse": (d) => scoreCommunityPulse(d),
  "abandonment-risk": scoreAbandonmentRisk,
  "code-aesthetics": (d) => scoreCodeAesthetics(d),
  "tooling-currency": scoreToolingCurrency,
  "hype-cycle": scoreHypeCycle,
  maintainability: (d) => scoreMaintainability(d),
  "dependency-hygiene": (d) => scoreDependencyHygiene(d),
  "release-discipline": scoreReleaseDiscipline,
  "ci-rigor": (d) => scoreCiRigor(d),
  "issue-responsiveness": (d) => scoreIssueResponsiveness(d),
  "contributor-diversity": (d) => scoreContributorDiversity(d),
  "api-stability": scoreApiStability,
  "onboarding-clarity": (d) => scoreOnboardingClarity(d),
  "license-clarity": (d) => scoreLicenseClarity(d),
  "chaos-factor": (d) => scoreChaosFactor(d),
};

/** Canonical standard order. The last (chaos factor) is excluded from the overall mean. */
export const GENRES: GenreDefinition[] = STANDARD_GENRE_IDS.map((id) => {
  const info = GENRE_INFO[id];
  const evaluate = SCORERS[id];
  return { id, label: info.label, short: info.short, pillar: info.pillar, evaluate, score: (d: RepoData, n: number) => evaluate(d, n).score };
});

/** Number of genres in the standard overall mean. */
export const STANDARD_AVERAGED = GENRES.length - 1;

/** UTC midnight of the given instant: the reference time for a day's worth of cards. */
export function startOfUtcDay(ms: number): number {
  return Math.floor(ms / DAY_MS) * DAY_MS;
}

/** Mean of every genre except chaos factor, rounded. */
export function overallScore(genres: { id: GenreId; score: number }[]): number {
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

/** A GenreScore with labels and pillar filled in from the registry. */
export function genreScore(id: GenreId, score: number, evidence: string): GenreScore {
  const info = GENRE_INFO[id];
  return { id, label: info.label, short: info.short, score, evidence, pillar: info.pillar, pass: info.pass };
}

/**
 * Scores every standard genre and derives overall, archetype, verdict, origin and tips.
 * Genres listed in data.notScored score NOT_SCORED and are left out of the archetype pick,
 * so a placeholder 50 can never become the highest or lowest genre. When data.unavailable
 * is set (GitHub could not be read at all) every genre is NOT_SCORED and the verdict says so.
 */
export function scoreRepo(data: RepoData, asOfMs: number): ScoreResult {
  const base = {
    owner: data.owner,
    repo: data.name,
    fullName: data.fullName,
    asOf: new Date(asOfMs).toISOString(),
    degraded: [...new Set(data.degraded ?? [])],
    depth: "standard" as const,
  };
  if (data.unavailable) {
    return {
      ...base,
      genres: GENRES.map((g) => genreScore(g.id, NOT_SCORED, UNAVAILABLE_EVIDENCE)),
      overall: NOT_SCORED,
      chaos: NOT_SCORED,
      archetype: UNAVAILABLE_ARCHETYPE,
      verdict: UNAVAILABLE_VERDICT,
      notScored: GENRES.map((g) => g.id),
      unavailable: true,
      origin: null,
      tips: [],
      facts: null,
    };
  }
  const unavailable = new Set<GenreId>(data.notScored ?? []);
  const genres: GenreScore[] = GENRES.map((g) => {
    const r = unavailable.has(g.id) ? { score: NOT_SCORED, evidence: NOT_SCORED_EVIDENCE } : g.evaluate(data, asOfMs);
    return genreScore(g.id, r.score, r.evidence);
  });
  const notScored = GENRES.map((g) => g.id as GenreId).filter((id) => unavailable.has(id));
  const scored = genres.filter((g) => unavailable.has(g.id) === false && g.id !== "chaos-factor");
  const { archetype, verdict } = scored.length > 0 ? pickArchetype(scored) : { archetype: UNAVAILABLE_ARCHETYPE, verdict: UNAVAILABLE_VERDICT };
  return {
    ...base,
    genres,
    overall: overallScore(genres),
    chaos: genres.find((g) => g.id === "chaos-factor")?.score ?? 0,
    archetype,
    verdict,
    notScored,
    unavailable: false,
    origin: classifyOrigin(data, asOfMs),
    tips: improvementTips(data, genres, asOfMs, STANDARD_AVERAGED, {}, notScored),
    facts: { stars: data.stars, forks: data.forks, commits30: data.commitsLast30Days, openIssues: data.openIssueCount, releases: data.releaseCount },
  };
}
