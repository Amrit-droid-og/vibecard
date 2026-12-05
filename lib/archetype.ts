/**
 * Rule-based archetype label and verdict line, picked from the ranking of the averaged
 * genres (19 standard, 31 deep) (chaos factor never participates). Every string here reaches the card: sentence
 * case, no exclamation marks, archetype at most 3 words, verdict at most 60 characters.
 *
 * The label set was pruned with scripts/archetype-distribution.ts: labels that never fired
 * across the 50 most-starred active repos were removed, and the label that covered 45
 * percent of them (The odd inventor) was split by the second-highest genre.
 */

import type { GenreId, GenreScore } from "./types";

export const ARCHETYPE_MAX_WORDS = 3;
export const VERDICT_MAX_CHARS = 60;

type CoreGenre = Exclude<GenreId, "chaos-factor">;

export const ARCHETYPES = {
  liveWire: "The live wire",
  oddInventor: "The odd inventor",
  cultClassic: "The cult classic",
  carefulBuilder: "The careful builder",
  madScientist: "The mad scientist",
  testBunker: "The test bunker",
  stableWorkhorse: "The stable workhorse",
  hypeMachine: "The hype machine",
  quietUtility: "The quiet utility",
} as const;

/** Every label the mapping can produce. */
export const ALL_ARCHETYPES: string[] = Object.values(ARCHETYPES);

/** Label when a genre ranks highest and no pair or split rule applies. */
export const DEFAULT_ARCHETYPES: Record<CoreGenre, string> = {
  heat: ARCHETYPES.liveWire,
  "pattern-originality": ARCHETYPES.oddInventor,
  "security-posture": ARCHETYPES.carefulBuilder,
  "doc-gospel": ARCHETYPES.carefulBuilder,
  "test-signal": ARCHETYPES.testBunker,
  "community-pulse": ARCHETYPES.liveWire,
  "abandonment-risk": ARCHETYPES.stableWorkhorse,
  "code-aesthetics": ARCHETYPES.quietUtility,
  "tooling-currency": ARCHETYPES.liveWire,
  "hype-cycle": ARCHETYPES.hypeMachine,
  maintainability: ARCHETYPES.quietUtility,
  "dependency-hygiene": ARCHETYPES.carefulBuilder,
  "release-discipline": ARCHETYPES.stableWorkhorse,
  "ci-rigor": ARCHETYPES.testBunker,
  "issue-responsiveness": ARCHETYPES.liveWire,
  "contributor-diversity": ARCHETYPES.liveWire,
  "api-stability": ARCHETYPES.stableWorkhorse,
  "onboarding-clarity": ARCHETYPES.carefulBuilder,
  "license-clarity": ARCHETYPES.quietUtility,
  "architecture-coherence": ARCHETYPES.carefulBuilder,
  "abstraction-discipline": ARCHETYPES.quietUtility,
  "error-handling-depth": ARCHETYPES.testBunker,
  "edge-case-coverage": ARCHETYPES.testBunker,
  "naming-precision": ARCHETYPES.quietUtility,
  "state-predictability": ARCHETYPES.stableWorkhorse,
  "performance-awareness": ARCHETYPES.quietUtility,
  "security-boundary-rigor": ARCHETYPES.carefulBuilder,
  "test-meaningfulness": ARCHETYPES.testBunker,
  "domain-modeling": ARCHETYPES.oddInventor,
  "dead-code-restraint": ARCHETYPES.quietUtility,
  "refactor-readiness": ARCHETYPES.stableWorkhorse,
};

/** Pair rules keyed "highest>lowest"; checked first. */
export const PAIR_ARCHETYPES: Record<string, string> = {
  "pattern-originality>doc-gospel": ARCHETYPES.madScientist,
  "pattern-originality>test-signal": ARCHETYPES.madScientist,
  "abandonment-risk>hype-cycle": ARCHETYPES.quietUtility,
};

/**
 * Split for repos led by pattern originality, keyed by the second-highest genre: original
 * and popular, original and rigorous, otherwise original and steady.
 */
export const ORIGINALITY_SPLIT: Partial<Record<CoreGenre, string>> = {
  "hype-cycle": ARCHETYPES.cultClassic,
  "test-signal": ARCHETYPES.carefulBuilder,
  "doc-gospel": ARCHETYPES.carefulBuilder,
  "security-posture": ARCHETYPES.carefulBuilder,
};

/** Pill and verdict for a card built when GitHub could not be read at all. */
export const UNAVAILABLE_ARCHETYPE = "No data";
export const UNAVAILABLE_VERDICT = "GitHub request failed.";

/** Verdict when every genre has the same score, so nothing leads or lags. */
export const EVEN_VERDICT = "Every genre sits at the same score.";

/** Noun phrase for a genre that leads. Sentence case. */
export const STRENGTHS: Record<CoreGenre, string> = {
  heat: "Commit activity",
  "pattern-originality": "Originality",
  "security-posture": "Security hygiene",
  "doc-gospel": "Documentation",
  "test-signal": "Testing",
  "community-pulse": "Community",
  "abandonment-risk": "Upkeep",
  "code-aesthetics": "Code style",
  "tooling-currency": "Dependency freshness",
  "hype-cycle": "Star growth",
  maintainability: "Maintainability",
  "dependency-hygiene": "Dependency hygiene",
  "release-discipline": "Release discipline",
  "ci-rigor": "CI rigor",
  "issue-responsiveness": "Issue response",
  "contributor-diversity": "Contributor spread",
  "api-stability": "API stability",
  "onboarding-clarity": "Onboarding",
  "license-clarity": "Licensing",
  "architecture-coherence": "Architecture",
  "abstraction-discipline": "Abstraction",
  "error-handling-depth": "Error handling",
  "edge-case-coverage": "Edge cases",
  "naming-precision": "Naming",
  "state-predictability": "State handling",
  "performance-awareness": "Performance",
  "security-boundary-rigor": "Input safety",
  "test-meaningfulness": "Test value",
  "domain-modeling": "Domain modeling",
  "dead-code-restraint": "Code restraint",
  "refactor-readiness": "Refactorability",
};

/** Noun phrase for a genre that lags. Lowercase, it follows a comma. */
export const WEAKNESSES: Record<CoreGenre, string> = {
  heat: "commit activity",
  "pattern-originality": "originality",
  "security-posture": "security hygiene",
  "doc-gospel": "documentation",
  "test-signal": "testing",
  "community-pulse": "community",
  "abandonment-risk": "upkeep",
  "code-aesthetics": "code style",
  "tooling-currency": "dependency freshness",
  "hype-cycle": "star growth",
  maintainability: "maintainability",
  "dependency-hygiene": "dependency hygiene",
  "release-discipline": "releases",
  "ci-rigor": "CI rigor",
  "issue-responsiveness": "issue response",
  "contributor-diversity": "contributor spread",
  "api-stability": "API stability",
  "onboarding-clarity": "onboarding",
  "license-clarity": "licensing",
  "architecture-coherence": "architecture",
  "abstraction-discipline": "abstraction",
  "error-handling-depth": "error handling",
  "edge-case-coverage": "edge cases",
  "naming-precision": "naming",
  "state-predictability": "state handling",
  "performance-awareness": "performance",
  "security-boundary-rigor": "input safety",
  "test-meaningfulness": "test value",
  "domain-modeling": "domain modeling",
  "dead-code-restraint": "dead code",
  "refactor-readiness": "refactorability",
};

/**
 * Core genres from highest to lowest score; ties keep canonical order. The highest is the
 * first maximum and the lowest the first minimum, matching extremes().
 */
export function ranked(genres: GenreScore[]): GenreScore[] {
  const core = genres.filter((g) => g.id !== "chaos-factor");
  if (core.length === 0) throw new Error("no genres to rank");
  return [...core].sort((a, b) => b.score - a.score);
}

/** Highest and lowest core genres; ties go to the earlier genre in canonical order. */
export function extremes(genres: GenreScore[]): { high: GenreScore; low: GenreScore } {
  const core = genres.filter((g) => g.id !== "chaos-factor");
  if (core.length === 0) throw new Error("no genres to rank");
  let high = core[0];
  let low = core[0];
  for (const g of core) {
    if (g.score > high.score) high = g;
    if (g.score < low.score) low = g;
  }
  return { high, low };
}

/** Archetype for the highest, lowest and second-highest genres. */
export function archetypeFor(highId: CoreGenre, lowId: CoreGenre, secondId: CoreGenre | null): string {
  const pair = PAIR_ARCHETYPES[`${highId}>${lowId}`];
  if (pair) return pair;
  if (highId === "pattern-originality" && secondId !== null) {
    const split = ORIGINALITY_SPLIT[secondId];
    if (split) return split;
  }
  return DEFAULT_ARCHETYPES[highId];
}

export function verdictForPair(highId: CoreGenre, lowId: CoreGenre): string {
  return `${STRENGTHS[highId]} leads, ${WEAKNESSES[lowId]} lags.`;
}

function clampVerdict(s: string): string {
  return s.length <= VERDICT_MAX_CHARS ? s : `${s.slice(0, VERDICT_MAX_CHARS - 1).trimEnd()}.`;
}

/** Picks the archetype and verdict for a set of genre scores. */
export function pickArchetype(genres: GenreScore[]): { archetype: string; verdict: string } {
  const { high, low } = extremes(genres);
  const order = ranked(genres);
  const second = order.find((g) => g.id !== high.id) ?? null;
  const highId = high.id as CoreGenre;
  const lowId = low.id as CoreGenre;
  const archetype = archetypeFor(highId, lowId, second ? (second.id as CoreGenre) : null);
  if (high.id === low.id || high.score === low.score) return { archetype, verdict: EVEN_VERDICT };
  return { archetype, verdict: clampVerdict(verdictForPair(highId, lowId)) };
}
