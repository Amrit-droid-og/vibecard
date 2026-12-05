/**
 * The genre registry: every genre's id, labels, pillar and pass. One source for the
 * scorers, the data layer, the renderer and the web UI. No imports beyond types, so client
 * components can use it.
 *
 * Standard pass: 20 genres, keyless and deterministic (19 averaged plus chaos factor).
 * Deep pass: the 20 plus 12 code-level genres scored with the visitor's own model key.
 */

export const STANDARD_GENRE_IDS = [
  "heat",
  "pattern-originality",
  "security-posture",
  "doc-gospel",
  "test-signal",
  "community-pulse",
  "abandonment-risk",
  "code-aesthetics",
  "tooling-currency",
  "hype-cycle",
  "maintainability",
  "dependency-hygiene",
  "release-discipline",
  "ci-rigor",
  "issue-responsiveness",
  "contributor-diversity",
  "api-stability",
  "onboarding-clarity",
  "license-clarity",
  "chaos-factor",
] as const;

export const DEEP_GENRE_IDS = [
  "architecture-coherence",
  "abstraction-discipline",
  "error-handling-depth",
  "edge-case-coverage",
  "naming-precision",
  "state-predictability",
  "performance-awareness",
  "security-boundary-rigor",
  "test-meaningfulness",
  "domain-modeling",
  "dead-code-restraint",
  "refactor-readiness",
] as const;

export type StandardGenreId = (typeof STANDARD_GENRE_IDS)[number];
export type DeepGenreId = (typeof DEEP_GENRE_IDS)[number];
export type GenreId = StandardGenreId | DeepGenreId;

/** All 32 in canonical order: the 20 standard genres (chaos factor last), then the 12 deep genres. */
export const ALL_GENRE_IDS: GenreId[] = [...STANDARD_GENRE_IDS, ...DEEP_GENRE_IDS];

export type PillarId = "activity" | "community" | "quality" | "security" | "docs" | "design";

export interface PillarInfo {
  id: PillarId;
  label: string;
}

/** Macro axes of the radar, in clockwise order from 12 o'clock. */
export const PILLARS: PillarInfo[] = [
  { id: "activity", label: "Activity" },
  { id: "community", label: "Community" },
  { id: "quality", label: "Quality" },
  { id: "security", label: "Security" },
  { id: "docs", label: "Docs" },
  { id: "design", label: "Design" },
];

export interface GenreInfo {
  id: GenreId;
  /** Sentence-case display name. */
  label: string;
  /** Short name for tight spaces. */
  short: string;
  pillar: PillarId;
  pass: "standard" | "deep";
  /** What the genre reads, one plain sentence for the web UI. */
  reads: string;
}

export const GENRE_INFO: Record<GenreId, GenreInfo> = {
  heat: { id: "heat", label: "Heat", short: "Heat", pillar: "activity", pass: "standard", reads: "Recent pushes, commits in the last 30 days and pull request merge time." },
  "pattern-originality": { id: "pattern-originality", label: "Pattern originality", short: "Originality", pillar: "design", pass: "standard", reads: "Template leftovers, file type variety and unconventional folders." },
  "security-posture": { id: "security-posture", label: "Security posture", short: "Security", pillar: "security", pass: "standard", reads: "Security policy, update bot, code scanning, lockfile and known advisories." },
  "doc-gospel": { id: "doc-gospel", label: "Doc gospel", short: "Docs", pillar: "docs", pass: "standard", reads: "README length and code blocks, docs folder, examples and API docs." },
  "test-signal": { id: "test-signal", label: "Test signal", short: "Tests", pillar: "quality", pass: "standard", reads: "Test files per source file, CI and coverage config." },
  "community-pulse": { id: "community-pulse", label: "Community pulse", short: "Community", pillar: "community", pass: "standard", reads: "Distinct recent committers, issue close time and discussions." },
  "abandonment-risk": { id: "abandonment-risk", label: "Abandonment risk", short: "Upkeep", pillar: "activity", pass: "standard", reads: "Time since the last commit, stale issues, dependency upkeep. 100 means low risk." },
  "code-aesthetics": { id: "code-aesthetics", label: "Code aesthetics", short: "Aesthetics", pillar: "design", pass: "standard", reads: "Lint and formatter config, file naming consistency and file size." },
  "tooling-currency": { id: "tooling-currency", label: "Tooling currency", short: "Tooling", pillar: "security", pass: "standard", reads: "Age of the dependency releases in use and the framework major version." },
  "hype-cycle": { id: "hype-cycle", label: "Hype cycle", short: "Hype", pillar: "community", pass: "standard", reads: "Stars per day since creation and forks per star." },
  maintainability: { id: "maintainability", label: "Maintainability", short: "Maintainability", pillar: "design", pass: "standard", reads: "Source file sizes, TODO density and lines per function." },
  "dependency-hygiene": { id: "dependency-hygiene", label: "Dependency hygiene", short: "Dependencies", pillar: "security", pass: "standard", reads: "Lockfile pinning, open version ranges, dependency count and manifest cleanliness." },
  "release-discipline": { id: "release-discipline", label: "Release discipline", short: "Releases", pillar: "activity", pass: "standard", reads: "Tagged releases, semantic version tags and release cadence." },
  "ci-rigor": { id: "ci-rigor", label: "CI rigor", short: "CI", pillar: "quality", pass: "standard", reads: "Workflows that build, lint and test, run on pull requests and across a matrix." },
  "issue-responsiveness": { id: "issue-responsiveness", label: "Issue responsiveness", short: "Issues", pillar: "community", pass: "standard", reads: "Issue close time, open to closed ratio and stale backlog." },
  "contributor-diversity": { id: "contributor-diversity", label: "Contributor diversity", short: "Contributors", pillar: "community", pass: "standard", reads: "Bus factor, outside pull requests merged and how commits spread across people." },
  "api-stability": { id: "api-stability", label: "API stability", short: "API", pillar: "docs", pass: "standard", reads: "Major version cadence, a CHANGELOG or migration guide, and deprecation notes." },
  "onboarding-clarity": { id: "onboarding-clarity", label: "Onboarding clarity", short: "Onboarding", pillar: "docs", pass: "standard", reads: "Contributing guide, issue and pull request templates and setup instructions." },
  "license-clarity": { id: "license-clarity", label: "License clarity", short: "License", pillar: "docs", pass: "standard", reads: "A recognized SPDX license, a license file and dependency license manifests." },
  "chaos-factor": { id: "chaos-factor", label: "Chaos factor", short: "Chaos", pillar: "design", pass: "standard", reads: "Language sprawl, contradicting configs and stray files. Not part of overall." },
  "architecture-coherence": { id: "architecture-coherence", label: "Architecture coherence", short: "Architecture", pillar: "design", pass: "deep", reads: "Whether modules have clear roles and dependencies point one way." },
  "abstraction-discipline": { id: "abstraction-discipline", label: "Abstraction discipline", short: "Abstraction", pillar: "design", pass: "deep", reads: "Abstractions that earn their place, without needless layers or leaks." },
  "error-handling-depth": { id: "error-handling-depth", label: "Error handling depth", short: "Errors", pillar: "quality", pass: "deep", reads: "Errors caught where they can be handled, with context, never swallowed." },
  "edge-case-coverage": { id: "edge-case-coverage", label: "Edge case coverage", short: "Edge cases", pillar: "quality", pass: "deep", reads: "Empty, missing, large and malformed inputs handled in code and tests." },
  "naming-precision": { id: "naming-precision", label: "Naming precision", short: "Naming", pillar: "design", pass: "deep", reads: "Names that say what a thing is or does, used consistently." },
  "state-predictability": { id: "state-predictability", label: "State predictability", short: "State", pillar: "design", pass: "deep", reads: "Little shared mutable state, clear ownership and pure functions where possible." },
  "performance-awareness": { id: "performance-awareness", label: "Performance awareness", short: "Performance", pillar: "quality", pass: "deep", reads: "Sensible data structures, no needless repeated work, bounded resource use." },
  "security-boundary-rigor": { id: "security-boundary-rigor", label: "Security boundary rigor", short: "Boundaries", pillar: "security", pass: "deep", reads: "Input validated at trust boundaries, secrets kept out of code, safe defaults." },
  "test-meaningfulness": { id: "test-meaningfulness", label: "Test meaningfulness", short: "Test value", pillar: "quality", pass: "deep", reads: "Tests that assert behavior and failure cases rather than just running code." },
  "domain-modeling": { id: "domain-modeling", label: "Domain modeling", short: "Domain", pillar: "design", pass: "deep", reads: "Types and modules that mirror the problem domain and its rules." },
  "dead-code-restraint": { id: "dead-code-restraint", label: "Dead code restraint", short: "Dead code", pillar: "design", pass: "deep", reads: "Little commented out, unused or duplicated code." },
  "refactor-readiness": { id: "refactor-readiness", label: "Refactor readiness", short: "Refactoring", pillar: "design", pass: "deep", reads: "Code that can change safely: small units, tests around them, low coupling." },
};

export function genreInfo(id: GenreId): GenreInfo {
  return GENRE_INFO[id];
}

export function isDeepGenre(id: GenreId): id is DeepGenreId {
  return GENRE_INFO[id].pass === "deep";
}

/** Analysis depth: the keyless 20-genre pass or the 32-genre pass with the visitor's key. */
export type Depth = "standard" | "deep";

export const DEPTH_GENRE_COUNT: Record<Depth, number> = { standard: 20, deep: 32 };

/** Mean score per pillar over the given genres, chaos factor excluded; pillars with no genres are null. */
export function pillarScores(genres: { id: GenreId; score: number }[]): { id: PillarId; label: string; score: number | null; count: number }[] {
  return PILLARS.map((p) => {
    const members = genres.filter((g) => g.id !== "chaos-factor" && GENRE_INFO[g.id].pillar === p.id);
    const score = members.length === 0 ? null : Math.round(members.reduce((a, g) => a + g.score, 0) / members.length);
    return { id: p.id, label: p.label, score, count: members.length };
  });
}
