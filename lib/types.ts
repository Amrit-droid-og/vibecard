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

export type GenreId =
  | "heat"
  | "pattern-originality"
  | "security-posture"
  | "doc-gospel"
  | "test-signal"
  | "community-pulse"
  | "abandonment-risk"
  | "code-aesthetics"
  | "tooling-currency"
  | "hype-cycle"
  | "maintainability"
  | "chaos-factor";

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
}

export interface ScoreResult {
  owner: string;
  repo: string;
  fullName: string;
  /** All 12 genres in canonical order. */
  genres: GenreScore[];
  /** Mean of genres 1 through 11, rounded. Chaos factor is excluded. */
  overall: number;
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
