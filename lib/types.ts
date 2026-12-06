/**
 * Shared types for the data layer, the scoring layer and the renderer.
 * RepoData is the normalized output of lib/github.ts; scoring reads only RepoData.
 */

export type Ecosystem = "npm" | "pypi" | "cargo" | "go";

/** A blob from the repo tree at the default branch head. */
export interface RepoFile {
  path: string;
  /** Size in bytes. */
  size: number;
}

export interface CommitInfo {
  /** ISO timestamp of the commit. */
  date: string;
  /** Stable author identity: login, else email, else name. */
  author: string;
  /** Full commit message; empty when unknown. */
  message: string;
  /** Lines added and deleted; null when the source does not report them (REST). */
  additions: number | null;
  deletions: number | null;
}

export interface ReleaseInfo {
  tag: string;
  publishedAt: string | null;
  prerelease: boolean;
}

export interface PullInfo {
  /** GitHub author association: OWNER, MEMBER, COLLABORATOR, CONTRIBUTOR, FIRST_TIME_CONTRIBUTOR, NONE. */
  authorAssociation: string | null;
  /** Review count; null when unknown. */
  reviews: number | null;
}

export interface LanguageShare {
  name: string;
  bytes: number;
}

export interface Dependency {
  name: string;
  /** Raw version spec as declared in the manifest. */
  declared: string;
  dev: boolean;
}

/** Registry facts for one dependency, from the deps.dev index. */
export interface DependencyRelease {
  name: string;
  declared: string;
  /** Major version parsed from the declared spec, null when unparseable. */
  declaredMajor: number | null;
  /** Minor version parsed from the declared spec, used for 0.x packages. */
  declaredMinor: number | null;
  /** Latest stable version, null when the registry lookup failed. */
  latest: string | null;
  latestMajor: number | null;
  latestMinor: number | null;
  /** Publish time of the release the declared spec resolves to (newest in range for ^ and ~). */
  declaredPublishedAt: string | null;
  /** Most recent publish of any version of the package. */
  lastPublishedAt: string | null;
  /** Exact registry version the declared spec resolves to (the default version for open ranges). */
  resolvedVersion: string | null;
  /** Known advisories at resolvedVersion, from deps.dev; null when the lookup did not answer. */
  advisories: number | null;
}

export interface Manifest {
  ecosystem: Ecosystem;
  /** Path of the manifest file, for example package.json. */
  path: string;
  dependencies: Dependency[];
}

export interface Lockfile {
  path: string;
  /** Date of the last commit that touched the lockfile. */
  lastCommitAt: string | null;
}

export interface SourceSample {
  path: string;
  content: string;
}

export interface Workflow {
  name: string;
  content: string;
}

/** Which GitHub path produced a RepoData: the batched GraphQL query, the REST fallback, or neither. */
export type DataSource = "graphql" | "rest" | "none";

/** Normalized repo facts. No scoring logic produces or reads anything outside this shape. */
export interface RepoData {
  owner: string;
  name: string;
  fullName: string;
  /** Owner avatar as a data URI, embedded so rendering never touches the network. */
  avatarDataUri: string | null;
  createdAt: string | null;
  pushedAt: string | null;
  stars: number;
  forks: number;
  primaryLanguage: string | null;
  license: string | null;
  /** GitHub's own flag for a security policy (repo or organization level); null when unknown. */
  securityPolicyEnabled: boolean | null;
  isArchived: boolean;
  /** Repository size reported by GitHub, in kilobytes. */
  diskUsageKb: number;
  hasDiscussions: boolean;
  /** Null when the REST fallback ran: REST has no discussion count. */
  discussionCount: number | null;
  languages: LanguageShare[];
  /** Up to the last 30 commits on the default branch, newest first. */
  commits: CommitInfo[];
  /** Commits on the default branch in the 30 days before the reference time. */
  commitsLast30Days: number;
  openIssueCount: number;
  closedIssueCount: number;
  /** Mean days from open to close over the 30 most recently updated closed issues; null when unknown. */
  meanIssueCloseDays: number | null;
  /** Open issues not updated in 180 days. */
  staleOpenIssueCount: number;
  /** Mean hours from open to merge over the 30 most recently updated merged PRs; null when unknown. */
  meanPrMergeHours: number | null;
  /** Up to the 20 most recent releases, newest first. */
  releases: ReleaseInfo[];
  /** Total releases; null when unknown. */
  releaseCount: number | null;
  /** Up to the 30 most recent tag names. */
  tags: string[];
  /** Total tags; null when unknown. */
  tagCount: number | null;
  /** The 30 most recently updated merged pull requests. */
  mergedPrs: PullInfo[];
  /** Pull request totals; null when unknown (REST). */
  mergedPrCount: number | null;
  closedUnmergedPrCount: number | null;
  openPrCount: number | null;
  /** Commit SHA at the default branch head; null for an empty repo. */
  headOid: string | null;
  /** Every blob in the tree, sorted by path. */
  files: RepoFile[];
  treeTruncated: boolean;
  readme: string | null;
  workflows: Workflow[];
  /** Raw text of root package.json and pyproject.toml, for tool settings kept inside them. */
  rootConfigs: { path: string; content: string }[];
  manifest: Manifest | null;
  lockfile: Lockfile | null;
  /** Registry facts for the top dependencies, excluding the primary framework. */
  dependencyReleases: DependencyRelease[];
  /** Registry facts for the primary framework, when one is detected. */
  framework: DependencyRelease | null;
  /** A deterministic sample of source files, used for density measures. */
  sourceSamples: SourceSample[];
  /** Plain reasons for everything that failed, for example "deps.dev timeout". */
  degraded: string[];
  /** Genres whose input failed; they score 50 and are reported as not scored. */
  notScored: GenreId[];
  /** True when neither the GraphQL path nor the REST fallback answered: every genre is not scored. */
  unavailable: boolean;
  source: DataSource;
}

export type { DeepGenreId, Depth, GenreId, PillarId, StandardGenreId } from "./genres";
import type { Depth, GenreId, PillarId } from "./genres";

/** Whether a repo reads as mostly written with AI tools or by people. A heuristic estimate. */
export interface OriginClassification {
  label: "Vibe-coded" | "Made by people";
  /** One factual line, sentence case, under 70 characters. */
  reason: string;
  /** 0-100, how strongly the indicators point to vibe-coded. Internal weight, shown as a bar. */
  confidence: number;
  /** Which pass produced the label. */
  basis: Depth;
  /** Every signal that moved the estimate, with its points (positive toward vibe-coded). */
  signals: OriginSignal[];
}

/** One origin signal: a plain label (sentence case, under 70 characters) and its points. */
export interface OriginSignal {
  label: string;
  points: number;
}

/** One ranked improvement for a low-scoring genre. */
export interface ImprovementTip {
  genre: GenreId;
  label: string;
  score: number;
  /** Estimated genre points gained by doing the action, capped so score plus gain is at most 100. */
  gain: number;
  /** Estimated change in the overall score, rounded to one decimal. */
  overallGain: number;
  /** One concrete action, sentence case. */
  action: string;
}
export interface GenreScore {
  id: GenreId;
  /** Sentence-case display name, for example "Pattern originality". */
  label: string;
  /** Short name for the radar axis. */
  short: string;
  /** Integer 0-100. */
  score: number;
  /** What drove the score, in one factual line: sentence case, under 70 characters. */
  evidence: string;
  pillar: PillarId;
  pass: "standard" | "deep";
}

/** Headline repo numbers shown on the card's stat strip. Plain GitHub counts, not scores. */
export interface CardFacts {
  stars: number;
  forks: number;
  /** Commits on the default branch in the 30 days before the reference time. */
  commits30: number;
  openIssues: number;
  /** Total releases; null when unknown. */
  releases: number | null;
}

export interface ScoreResult {
  owner: string;
  repo: string;
  fullName: string;
  /** Standard pass: the 20 standard genres. Deep pass: all 32. Canonical order. */
  genres: GenreScore[];
  /** Mean of every genre except chaos factor (19 or 31), rounded. */
  overall: number;
  depth: Depth;
  /** Null only for an unavailable card. */
  origin: OriginClassification | null;
  /** Up to five improvements, biggest overall gain first. */
  tips: ImprovementTip[];
  /** Headline counts for the stat strip; null for an unavailable card. */
  facts: CardFacts | null;
  /** Chaos factor, reported as-is. */
  chaos: number;
  archetype: string;
  verdict: string;
  /** ISO date (UTC midnight) the scores were computed against. */
  asOf: string;
  /** Plain reasons for outside hosts that failed while building this card. Empty when none did. */
  degraded: string[];
  /** Genres that scored a neutral 50 because their input failed. */
  notScored: GenreId[];
  /** True when GitHub could not be read at all; every genre is 50 and not scored. */
  unavailable: boolean;
}

/** Everything the card renderer needs. */
export interface CardInput extends ScoreResult {
  avatarDataUri: string | null;
}

export interface ApiScoreSuccess {
  ok: true;
  result: ScoreResult;
  /** Card hash for the versioned image URL; null for an unavailable card. */
  v: string | null;
}

export interface ApiScoreFailure {
  ok: false;
  error: string;
}

export type ApiScoreResponse = ApiScoreSuccess | ApiScoreFailure;

export interface ApiDeepSuccess {
  ok: true;
  /** The 32-genre result. Not cached anywhere on the server. */
  result: ScoreResult;
  /** The 32-genre card as a base64 PNG, for download. */
  png: string;
}

export interface ApiDeepFailure {
  ok: false;
  error: string;
}

export type ApiDeepResponse = ApiDeepSuccess | ApiDeepFailure;
