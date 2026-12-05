/**
 * GitHub data layer. Server only: imported by API routes, never by client components.
 *
 * Budget per card:
 *   - 1 GraphQL query (1 point) for metadata, the last 30 commits, issue and PR aggregates,
 *     languages and key file contents. It has a 6 second limit; very large repos (the
 *     kernel) used to make GitHub answer 502 after about 11 seconds.
 *   - 1 REST call for the recursive tree at HEAD, which GraphQL cannot return in one
 *     request. It runs alongside the query and revalidates with its ETag (a 304).
 *   - 1 REST call for the lockfile's last commit date, only when a lockfile exists.
 * When the GraphQL query fails (5xx, timeout, node limit), fetchRepoDataWithFallback reads
 * the same facts over REST, minus issue close and PR merge times. When both fail it
 * returns an unavailable RepoData and the card renders with every genre not scored.
 * Non-API fetches (avatar, raw file samples, deps.dev registry facts) are cached too.
 */

import { conditionalGet, LruCache, singleFlight } from "./cache";
import { ConfigError, GraphqlUnavailableError, InvalidInputError, MESSAGES, NotFoundError, RateLimitError, UpstreamError } from "./errors";
import { byString, isSourceFile, isTestFile, isVendored } from "./files";
import { safeFetchBytes, safeFetchJson, safeFetchText } from "./safe-fetch";
import type {
  CommitInfo,
  DataSource,
  Dependency,
  GenreId,
  DependencyRelease,
  Ecosystem,
  LanguageShare,
  Lockfile,
  Manifest,
  PullInfo,
  ReleaseInfo,
  RepoData,
  RepoFile,
  SourceSample,
  Workflow,
} from "./types";
import { STANDARD_GENRE_IDS } from "./genres";

const API = "https://api.github.com";
const CLIENT_NAME = "vibecard";

/* ------------------------------------------------------------------------------------ */
/* Input normalization                                                                   */
/* ------------------------------------------------------------------------------------ */

const OWNER_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const REPO_RE = /^[A-Za-z0-9._-]{1,100}$/;

/**
 * Accepts "owner/repo", "github.com/owner/repo", full https URLs (including /tree/... and
 * .git suffixes) and SSH remotes. Throws InvalidInputError for anything else.
 */
export function parseRepoInput(input: string): { owner: string; repo: string } {
  let s = (input ?? "").trim();
  if (s.length === 0 || s.length > 300) throw new InvalidInputError();
  s = s.replace(/^git@github\.com:/i, "github.com/");
  s = s.replace(/^(https?:\/\/)?(www\.)?/i, "");
  s = s.replace(/^github\.com\//i, "");
  s = s.split(/[?#]/)[0];
  const parts = s.split("/").filter((p) => p.length > 0);
  if (parts.length < 2) throw new InvalidInputError();
  const owner = parts[0];
  const repo = parts[1].replace(/\.git$/i, "");
  if (OWNER_RE.test(owner) === false || REPO_RE.test(repo) === false || repo === "." || repo === "..") {
    throw new InvalidInputError();
  }
  return { owner, repo };
}

/* ------------------------------------------------------------------------------------ */
/* Token and rate limits                                                                 */
/* ------------------------------------------------------------------------------------ */

function token(): string {
  const t = process.env.GITHUB_TOKEN;
  if (t === undefined || t.trim().length === 0) throw new ConfigError(MESSAGES.missingToken);
  return t.trim();
}

function authHeaders(): Record<string, string> {
  return {
    Authorization: `Bearer ${token()}`,
    "User-Agent": CLIENT_NAME,
    "X-GitHub-Api-Version": "2022-11-28",
  };
}

type Resource = "core" | "graphql" | "search";

interface RateSnapshot {
  limit: number;
  remaining: number;
  resetMs: number;
  seenAt: number;
}

const rateState: Record<Resource, RateSnapshot | undefined> = { core: undefined, graphql: undefined, search: undefined };
const rateRefreshFlight = new Map<string, Promise<void>>();

/** Fraction of quota below which calls are refused before they are made. */
export const RATE_FLOOR = 0.1;

/** Records X-RateLimit-* headers from any GitHub API response. */
function recordRateHeaders(headers: Headers | Record<string, string>): void {
  const get = (name: string): string | null =>
    headers instanceof Headers ? headers.get(name) : (headers[name] ?? null);
  const resource = get("x-ratelimit-resource");
  const limit = Number(get("x-ratelimit-limit"));
  const remaining = Number(get("x-ratelimit-remaining"));
  const reset = Number(get("x-ratelimit-reset"));
  if ((resource === "core" || resource === "graphql" || resource === "search") && Number.isFinite(limit) && Number.isFinite(remaining) && limit > 0) {
    rateState[resource] = { limit, remaining, resetMs: reset * 1000, seenAt: Date.now() };
  }
}

/**
 * GET /rate_limit does not count against any quota. A network failure or timeout here keeps
 * the last snapshot instead of failing the card: the data calls that follow record fresh
 * rate headers anyway, and they have their own fallback. Only a rejected token throws.
 */
async function refreshRateLimit(): Promise<void> {
  return singleFlight(rateRefreshFlight, "rate", async () => {
    let res: Response;
    let json: { resources?: Record<string, { limit: number; remaining: number; reset: number }> };
    try {
      res = await fetch(`${API}/rate_limit`, {
        headers: authHeaders(),
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      });
      if (res.status === 401) throw new ConfigError(MESSAGES.badToken);
      if (res.ok === false) return;
      json = (await res.json()) as typeof json;
    } catch (err) {
      if (err instanceof ConfigError) throw err;
      return;
    }
    const now = Date.now();
    for (const r of ["core", "graphql", "search"] as const) {
      const v = json.resources?.[r];
      if (v) rateState[r] = { limit: v.limit, remaining: v.remaining, resetMs: v.reset * 1000, seenAt: now };
    }
  });
}

/**
 * Reads the last known X-RateLimit-Remaining for the resource (refreshing it when older
 * than a minute) and throws RateLimitError when under 10 percent of the limit.
 */
export async function checkRateLimit(resource: Resource): Promise<void> {
  const now = Date.now();
  let snap = rateState[resource];
  if (snap === undefined || now - snap.seenAt > 60000 || now > snap.resetMs) {
    await refreshRateLimit();
    snap = rateState[resource];
  }
  if (snap && snap.remaining < snap.limit * RATE_FLOOR && snap.resetMs > now) {
    throw new RateLimitError(snap.resetMs);
  }
}

/** Test hook: seed the rate limit state. */
export function setRateSnapshotForTest(resource: Resource, snap: RateSnapshot | undefined): void {
  rateState[resource] = snap;
}

function rateErrorFromResponse(res: Response): RateLimitError | null {
  const retryAfter = Number(res.headers.get("retry-after"));
  if (Number.isFinite(retryAfter) && retryAfter > 0) return new RateLimitError(Date.now() + retryAfter * 1000);
  if (res.headers.get("x-ratelimit-remaining") === "0") {
    return new RateLimitError(Number(res.headers.get("x-ratelimit-reset")) * 1000);
  }
  return null;
}

/* ------------------------------------------------------------------------------------ */
/* GraphQL                                                                               */
/* ------------------------------------------------------------------------------------ */

/** Lockfiles checked at the repo root, by ecosystem. */
const LOCKFILES: { path: string; ecosystem: Ecosystem | null }[] = [
  { path: "package-lock.json", ecosystem: "npm" },
  { path: "npm-shrinkwrap.json", ecosystem: "npm" },
  { path: "yarn.lock", ecosystem: "npm" },
  { path: "pnpm-lock.yaml", ecosystem: "npm" },
  { path: "bun.lockb", ecosystem: "npm" },
  { path: "bun.lock", ecosystem: "npm" },
  { path: "poetry.lock", ecosystem: "pypi" },
  { path: "Pipfile.lock", ecosystem: "pypi" },
  { path: "uv.lock", ecosystem: "pypi" },
  { path: "pdm.lock", ecosystem: "pypi" },
  { path: "Cargo.lock", ecosystem: "cargo" },
  { path: "go.sum", ecosystem: "go" },
  { path: "Gemfile.lock", ecosystem: null },
  { path: "composer.lock", ecosystem: null },
  { path: "mix.lock", ecosystem: null },
  { path: "pubspec.lock", ecosystem: null },
  { path: "Package.resolved", ecosystem: null },
  { path: "packages.lock.json", ecosystem: null },
  { path: "gradle.lockfile", ecosystem: null },
];

const README_PATHS = [
  "README.md", "readme.md", "Readme.md", "README.markdown", "README.rst", "README.txt",
  "README", "README.adoc", ".github/README.md", "docs/README.md",
];

const MANIFEST_PATHS: { alias: string; path: string }[] = [
  { alias: "packageJson", path: "package.json" },
  { alias: "requirementsTxt", path: "requirements.txt" },
  { alias: "pyprojectToml", path: "pyproject.toml" },
  { alias: "cargoToml", path: "Cargo.toml" },
  { alias: "goMod", path: "go.mod" },
];

function blobField(alias: string, path: string): string {
  return `${alias}: object(expression: ${JSON.stringify(`HEAD:${path}`)}) { ... on Blob { text } }`;
}

/**
 * The single batched query. Its cost is 1 point: every connection is top level or nested
 * under a single object, and none asks for more than 100 nodes. Every selection feeds a
 * scoring genre or the card:
 *   createdAt, stargazerCount, forkCount        hype cycle, heat (repo age)
 *   pushedAt, recent                            heat, abandonment risk, community pulse
 *   isArchived, openIssues, staleIssues          abandonment risk
 *   isSecurityPolicyEnabled                      security posture (counts org-level policies)
 *   releases, tags                               release discipline, API stability
 *   mergedPrs (association, reviews), PR totals  contributor diversity, origin
 *   recent (message, additions, deletions)       origin classification
 *   closedIssues (count and close times)         abandonment risk, community pulse
 *   mergedPrs (merge times)                      heat
 *   hasDiscussionsEnabled, discussions           community pulse
 *   diskUsage                                    chaos factor
 *   primaryLanguage, languages, licenseInfo      security posture, code aesthetics, pattern originality
 *   readme, manifests, workflows                 doc gospel, tooling currency, test signal, security posture
 *   oid                                          the tree, raw samples and lockfile lookups
 *   owner, name, nameWithOwner, isPrivate        the card header and the private repo guard
 * There is no commit count for the last 30 days: history(since:) { totalCount } walks
 * every commit in the window and took over 6 seconds on the kernel. commitsInWindow()
 * derives it from the 30 most recent commits instead.
 * Lockfile commit dates are not here: a path-filtered history on a repo with no such file
 * walks the whole history, which is what made the kernel time out. They are one REST call
 * after the tree shows which lockfile exists.
 */
export const REPO_QUERY = `
query RepoCard($owner: String!, $name: String!) {
  rateLimit { cost limit remaining resetAt }
  repository(owner: $owner, name: $name) {
    name
    nameWithOwner
    createdAt
    pushedAt
    stargazerCount
    forkCount
    isArchived
    isPrivate
    isSecurityPolicyEnabled
    diskUsage
    hasDiscussionsEnabled
    owner { login avatarUrl(size: 160) }
    primaryLanguage { name }
    licenseInfo { spdxId name }
    languages(first: 20, orderBy: { field: SIZE, direction: DESC }) { edges { size node { name } } }
    discussions { totalCount }
    openIssues: issues(states: OPEN) { totalCount }
    staleIssues: issues(states: OPEN, first: 100, orderBy: { field: UPDATED_AT, direction: ASC }) { nodes { updatedAt } }
    closedIssues: issues(states: CLOSED, first: 30, orderBy: { field: UPDATED_AT, direction: DESC }) { totalCount nodes { createdAt closedAt } }
    mergedPrs: pullRequests(states: MERGED, first: 30, orderBy: { field: UPDATED_AT, direction: DESC }) { totalCount nodes { createdAt mergedAt authorAssociation reviews { totalCount } } }
    closedPrs: pullRequests(states: CLOSED) { totalCount }
    openPrs: pullRequests(states: OPEN) { totalCount }
    releases(first: 20, orderBy: { field: CREATED_AT, direction: DESC }) { totalCount nodes { tagName publishedAt isPrerelease } }
    tags: refs(refPrefix: "refs/tags/", first: 30, orderBy: { field: TAG_COMMIT_DATE, direction: DESC }) { totalCount nodes { name } }
    defaultBranchRef {
      target {
        ... on Commit {
          oid
          recent: history(first: 30) { nodes { committedDate message additions deletions author { name email user { login } } } }
        }
      }
    }
    ${README_PATHS.map((p, i) => blobField(`readme${i}`, p)).join("\n    ")}
    ${MANIFEST_PATHS.map((m) => blobField(m.alias, m.path)).join("\n    ")}
    workflows: object(expression: "HEAD:.github/workflows") { ... on Tree { entries { name object { ... on Blob { text } } } } }
  }
}`;

/** Hard limit on the GraphQL call; past it the REST fallback takes over. */
export const GRAPHQL_TIMEOUT_MS = 6000;

type Blob = { text: string | null } | null;

type GqlCommitNode = {
  committedDate: string;
  message?: string | null;
  additions?: number | null;
  deletions?: number | null;
  author: { name: string | null; email: string | null; user: { login: string } | null } | null;
};

interface GqlRepo {
  name: string;
  nameWithOwner: string;
  createdAt: string;
  pushedAt: string | null;
  stargazerCount: number;
  forkCount: number;
  isArchived: boolean;
  isPrivate: boolean;
  isSecurityPolicyEnabled: boolean | null;
  diskUsage: number | null;
  hasDiscussionsEnabled: boolean;
  owner: { login: string; avatarUrl: string };
  primaryLanguage: { name: string } | null;
  licenseInfo: { spdxId: string | null; name: string } | null;
  languages: { edges: { size: number; node: { name: string } }[] } | null;
  discussions: { totalCount: number } | null;
  openIssues: { totalCount: number };
  staleIssues: { nodes: { updatedAt: string }[] };
  closedIssues: { totalCount: number; nodes: { createdAt: string; closedAt: string | null }[] };
  mergedPrs: { totalCount?: number; nodes: { createdAt: string; mergedAt: string | null; authorAssociation?: string | null; reviews?: { totalCount: number } | null }[] };
  closedPrs?: { totalCount: number } | null;
  openPrs?: { totalCount: number } | null;
  releases?: { totalCount: number; nodes: { tagName: string; publishedAt: string | null; isPrerelease: boolean }[] } | null;
  tags?: { totalCount: number; nodes: { name: string }[] } | null;
  defaultBranchRef: {
    target: {
      oid?: string;
      recent?: { nodes: GqlCommitNode[] };
    } | null;
  } | null;
  workflows: { entries: { name: string; object: Blob }[] } | null;
  [alias: string]: unknown;
}

interface GqlResponse {
  data?: { repository: GqlRepo | null; rateLimit?: { limit: number; remaining: number; resetAt: string } };
  errors?: { type?: string; message?: string }[];
}

const graphqlCache = new LruCache<GqlRepo>(300, 10 * 60 * 1000);

/**
 * Runs the batched query through safeFetch with a 6 second limit and no retry. Throws
 * GraphqlUnavailableError (which the fallback catches) on 5xx, timeout, network failure,
 * the node limit, or any other query error; NotFound, rate limit and token errors pass
 * through unchanged.
 */
async function fetchRepoGraphql(owner: string, name: string): Promise<GqlRepo> {
  const key = `${owner}/${name}`.toLowerCase();
  const cached = graphqlCache.get(key);
  if (cached) return cached;

  await checkRateLimit("graphql");
  let last: Response | null = null as Response | null;
  const res = await safeFetchText(`${API}/graphql`, {
    method: "POST",
    headers: { ...authHeaders(), "Content-Type": "application/json" },
    body: JSON.stringify({ query: REPO_QUERY, variables: { owner, name } }),
    timeoutMs: GRAPHQL_TIMEOUT_MS,
    retries: 0,
    label: "GitHub GraphQL",
    onResponse: (r) => {
      last = r;
      recordRateHeaders(r.headers);
    },
  });
  if (res.ok === false) {
    const status = last?.status ?? 0;
    if (status === 401) throw new ConfigError(MESSAGES.badToken);
    if ((status === 403 || status === 429) && last) throw rateErrorFromResponse(last) ?? new UpstreamError();
    throw new GraphqlUnavailableError(res.reason);
  }

  let json: GqlResponse;
  try {
    json = JSON.parse(res.data) as GqlResponse;
  } catch {
    throw new GraphqlUnavailableError("GitHub GraphQL bad json");
  }
  const rl = json.data?.rateLimit;
  if (rl) {
    rateState.graphql = { limit: rl.limit, remaining: rl.remaining, resetMs: Date.parse(rl.resetAt), seenAt: Date.now() };
  }
  const errors = json.errors ?? [];
  if (errors.some((e) => e.type === "RATE_LIMITED")) {
    throw new RateLimitError(rateState.graphql?.resetMs ?? Date.now() + 60000);
  }
  const repo = json.data?.repository ?? null;
  if (repo === null && (errors.length === 0 || errors.some((e) => e.type === "NOT_FOUND"))) throw new NotFoundError();
  if (errors.some((e) => e.type === "MAX_NODE_LIMIT_EXCEEDED" || /node limit/i.test(e.message ?? ""))) {
    throw new GraphqlUnavailableError("GitHub GraphQL node limit exceeded");
  }
  if (repo === null || errors.length > 0) throw new GraphqlUnavailableError("GitHub GraphQL error");
  if (repo.isPrivate) throw new NotFoundError();
  graphqlCache.set(key, repo);
  return repo;
}

/* ------------------------------------------------------------------------------------ */
/* REST: recursive tree                                                                  */
/* ------------------------------------------------------------------------------------ */

/**
 * Recursive tree at a ref. By commit SHA the content is immutable and revalidated rarely;
 * at HEAD (fetched alongside the GraphQL query, since the kernel's tree alone takes about
 * five seconds) it is revalidated with its ETag after a minute, which costs a 304.
 */
async function fetchTree(owner: string, name: string, ref: string): Promise<{ files: RepoFile[]; truncated: boolean }> {
  await checkRateLimit("core");
  const url = `${API}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/git/trees/${ref}?recursive=1`;
  let res;
  try {
    res = await conditionalGet(url, {
      headers: { ...authHeaders(), Accept: "application/vnd.github+json" },
      freshMs: ref === "HEAD" ? 60 * 1000 : 6 * 60 * 60 * 1000,
      onResponse: (r) => recordRateHeaders(r.headers),
      timeoutMs: 25000,
    });
  } catch {
    throw new UpstreamError();
  }
  if (res.status === 404) throw new NotFoundError();
  if (res.status === 409) return { files: [], truncated: false };
  if (res.status === 401) throw new ConfigError(MESSAGES.badToken);
  if (res.status === 403 || res.status === 429) {
    if (res.headers["x-ratelimit-remaining"] === "0") {
      throw new RateLimitError(Number(res.headers["x-ratelimit-reset"]) * 1000);
    }
    throw new UpstreamError();
  }
  if (res.status !== 200) throw new UpstreamError();
  const json = JSON.parse(res.body) as { tree?: { path: string; type: string; size?: number }[]; truncated?: boolean };
  const files = (json.tree ?? [])
    .filter((e) => e.type === "blob")
    .map((e) => ({ path: e.path, size: e.size ?? 0 }))
    .sort((a, b) => byString(a.path, b.path));
  return { files, truncated: json.truncated === true };
}

/* ------------------------------------------------------------------------------------ */
/* Avatar and raw samples (CDN, not the API)                                             */
/* ------------------------------------------------------------------------------------ */

const avatarCache = new LruCache<string>(500, 24 * 60 * 60 * 1000);

/** Image MIME type from magic bytes; null for anything that is not PNG, JPEG, GIF or WebP. */
export function sniffImageType(b: Uint8Array): string | null {
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length > 6 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return "image/gif";
  if (b.length > 12 && b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "image/webp";
  return null;
}

/** Owner avatar as a data URI, or the reason it could not be fetched (the card then draws an initial). */
async function fetchAvatarDataUri(url: string): Promise<{ uri: string | null; failure: string | null }> {
  const hit = avatarCache.get(url);
  if (hit !== undefined) return { uri: hit, failure: null };
  const res = await safeFetchBytes(url, { label: "avatar" });
  if (res.ok === false) return { uri: null, failure: res.reason };
  const type = sniffImageType(res.data);
  if (type === null) return { uri: null, failure: "avatar not an image" };
  if (res.data.length > 1_000_000) return { uri: null, failure: "avatar too large" };
  const uri = `data:${type};base64,${Buffer.from(res.data).toString("base64")}`;
  avatarCache.set(url, uri);
  return { uri, failure: null };
}

const SAMPLE_COUNT = 8;

/** Picks evenly spaced source files by path order, so the sample is stable for a commit. */
export function pickSamplePaths(files: RepoFile[], count: number = SAMPLE_COUNT): string[] {
  const candidates = files.filter((f) => isSourceFile(f.path) && f.size >= 100 && f.size <= 150_000);
  if (candidates.length <= count) return candidates.map((f) => f.path);
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    out.push(candidates[Math.floor((i * candidates.length) / count)].path);
  }
  return out;
}

/** Raw file bodies keyed by commit SHA and path, so entries never go stale. */
const sampleCache = new LruCache<string>(2000, 24 * 60 * 60 * 1000);

/** Base URL for raw file samples; overridable for degraded-mode checks. */
function rawBaseUrl(): string {
  return (process.env.RAW_GITHUB_BASE_URL ?? "https://raw.githubusercontent.com").replace(/\/$/, "");
}

/**
 * Fetches the sampled source files. Any failure (the tree said the file exists, so even a
 * 404 is a failure) is reported so the genre that reads samples can be marked unscored.
 */
async function fetchSourceSamples(
  owner: string,
  name: string,
  oid: string,
  files: RepoFile[],
): Promise<{ samples: SourceSample[]; failure: string | null }> {
  const paths = pickSamplePaths(files);
  const results = await Promise.all(
    paths.map(async (path) => {
      const encoded = path.split("/").map(encodeURIComponent).join("/");
      const url = `${rawBaseUrl()}/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/${oid}/${encoded}`;
      const hit = sampleCache.get(url);
      if (hit !== undefined) return { path, content: hit, failure: null };
      const res = await safeFetchText(url, { label: "raw.githubusercontent" });
      if (res.ok === false) return { path, content: null, failure: res.reason };
      sampleCache.set(url, res.data);
      return { path, content: res.data, failure: null };
    }),
  );
  const failure = results.find((r) => r.failure !== null)?.failure ?? null;
  const samples = results
    .filter((r): r is { path: string; content: string; failure: null } => r.content !== null)
    .map((r) => ({ path: r.path, content: r.content }));
  return { samples, failure };
}

/* ------------------------------------------------------------------------------------ */
/* Manifests and registry facts                                                          */
/* ------------------------------------------------------------------------------------ */

/** Known primary frameworks per ecosystem, in detection priority order. */
export const FRAMEWORKS: Record<Ecosystem, string[]> = {
  npm: [
    "next", "nuxt", "@sveltejs/kit", "astro", "gatsby", "@remix-run/react", "@angular/core",
    "@nestjs/core", "react-native", "electron", "vue", "svelte", "solid-js", "react", "express",
    "fastify", "koa", "hono",
  ],
  pypi: ["django", "fastapi", "flask", "starlette", "tornado", "pyramid", "aiohttp"],
  cargo: ["tauri", "bevy", "axum", "actix-web", "rocket", "tokio"],
  go: ["github.com/gin-gonic/gin", "github.com/labstack/echo/v4", "github.com/gofiber/fiber/v2", "github.com/spf13/cobra"],
};

/** Limits for the deep pass input: what is sent to the visitor's model provider. */
export const DEEP_MAX_FILES = 24;
export const DEEP_MAX_FILE_BYTES = 12_000;
export const DEEP_MAX_TOTAL_BYTES = 160_000;
export const DEEP_TREE_PATHS = 300;

const ENTRY_RE = /(^|\/)(index|main|app|server|cli|lib|mod|__init__|core)\.[a-z]+$/i;

/**
 * Picks representative files for the deep pass, deterministic for a tree: entry points
 * first, then the largest files of each top-level source folder, then a few tests, all
 * capped by DEEP_MAX_FILES. Vendored, generated and minified files are skipped.
 */
export function pickDeepPaths(files: RepoFile[], max: number = DEEP_MAX_FILES): string[] {
  const candidates = files.filter((f) => isSourceFile(f.path) && f.size >= 200 && f.size <= 200_000 && /\.min\./.test(f.path) === false);
  const tests = candidates.filter((f) => isTestFile(f.path));
  const code = candidates.filter((f) => isTestFile(f.path) === false);
  const picked: string[] = [];
  const add = (p: string) => {
    if (picked.length < max && picked.includes(p) === false) picked.push(p);
  };
  code.filter((f) => ENTRY_RE.test(f.path) && f.path.split("/").length <= 3).sort((a, b) => byString(a.path, b.path)).slice(0, 4).forEach((f) => add(f.path));
  const byDir = new Map<string, RepoFile[]>();
  for (const f of code) {
    const dir = f.path.includes("/") ? f.path.split("/").slice(0, 2).join("/") : ".";
    byDir.set(dir, [...(byDir.get(dir) ?? []), f]);
  }
  const dirs = [...byDir.keys()].sort(byString);
  const testSlots = Math.min(4, tests.length);
  for (let round = 0; picked.length < max - testSlots && round < 6; round++) {
    for (const d of dirs) {
      const list = (byDir.get(d) ?? []).sort((a, b) => b.size - a.size || byString(a.path, b.path));
      if (list[round]) add(list[round].path);
      if (picked.length >= max - testSlots) break;
    }
  }
  tests.sort((a, b) => b.size - a.size || byString(a.path, b.path)).slice(0, testSlots).forEach((f) => add(f.path));
  return picked;
}

/**
 * Source text for the deep pass, through safe-fetch and the shared raw-file cache. Each
 * file is cut at DEEP_MAX_FILE_BYTES and the set at DEEP_MAX_TOTAL_BYTES. Files that fail
 * to load are skipped; the pass needs at least one.
 */
export async function fetchDeepSources(
  owner: string,
  name: string,
  oid: string,
  files: RepoFile[],
): Promise<{ files: SourceSample[]; tree: string[]; truncated: boolean }> {
  const paths = pickDeepPaths(files);
  const loaded = await Promise.all(
    paths.map(async (path) => {
      const encoded = path.split("/").map(encodeURIComponent).join("/");
      const url = `${rawBaseUrl()}/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/${oid}/${encoded}`;
      const hit = sampleCache.get(url);
      if (hit !== undefined) return { path, content: hit };
      const res = await safeFetchText(url, { label: "raw.githubusercontent" });
      if (res.ok === false) return null;
      sampleCache.set(url, res.data);
      return { path, content: res.data };
    }),
  );
  let total = 0;
  let truncated = false;
  const out: SourceSample[] = [];
  for (const f of loaded) {
    if (f === null) continue;
    let content = f.content.length > DEEP_MAX_FILE_BYTES ? `${f.content.slice(0, DEEP_MAX_FILE_BYTES)}\n[cut]` : f.content;
    if (content !== f.content) truncated = true;
    if (total + content.length > DEEP_MAX_TOTAL_BYTES) {
      content = content.slice(0, Math.max(0, DEEP_MAX_TOTAL_BYTES - total));
      truncated = true;
    }
    if (content.length === 0) break;
    total += content.length;
    out.push({ path: f.path, content });
  }
  const tree = files.filter((f) => isVendored(f.path) === false).map((f) => f.path).slice(0, DEEP_TREE_PATHS);
  return { files: out, tree, truncated: truncated || files.length > DEEP_TREE_PATHS };
}

function parsePackageJson(text: string): Dependency[] {
  try {
    const json = JSON.parse(text) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
    const out: Dependency[] = [];
    for (const [name, declared] of Object.entries(json.dependencies ?? {})) out.push({ name, declared: String(declared), dev: false });
    for (const [name, declared] of Object.entries(json.devDependencies ?? {})) out.push({ name, declared: String(declared), dev: true });
    return out;
  } catch {
    return [];
  }
}

function normalizePypiName(name: string): string {
  return name.toLowerCase().replace(/[-_.]+/g, "-");
}

function parsePep508(line: string, dev: boolean): Dependency | null {
  const s = line.split("#")[0].split(";")[0].trim();
  if (s.length === 0 || s.startsWith("-") || s.includes("://") || s.startsWith(".")) return null;
  const m = /^([A-Za-z0-9][A-Za-z0-9._-]*)(\[[^\]]*\])?\s*(.*)$/.exec(s);
  if (m === null) return null;
  return { name: normalizePypiName(m[1]), declared: m[3].trim() || "*", dev };
}

function parseRequirements(text: string): Dependency[] {
  return text
    .split(/\r?\n/)
    .map((l) => parsePep508(l, false))
    .filter((d): d is Dependency => d !== null);
}

function parsePyproject(text: string): Dependency[] {
  const out: Dependency[] = [];
  const arr = /\[project\][\s\S]*?\ndependencies\s*=\s*\[([\s\S]*?)\]/.exec(text);
  if (arr) {
    for (const m of arr[1].matchAll(/["']([^"']+)["']/g)) {
      const d = parsePep508(m[1], false);
      if (d) out.push(d);
    }
  }
  const poetry = /\[tool\.poetry\.dependencies\]([\s\S]*?)(\n\[|$)/.exec(text);
  if (poetry) {
    for (const line of poetry[1].split(/\r?\n/)) {
      const m = /^\s*([A-Za-z0-9][A-Za-z0-9._-]*)\s*=\s*(?:"([^"]*)"|\{[^}]*version\s*=\s*"([^"]*)")/.exec(line);
      if (m && m[1].toLowerCase() !== "python") out.push({ name: normalizePypiName(m[1]), declared: m[2] ?? m[3] ?? "*", dev: false });
    }
  }
  return out;
}

function parseCargoToml(text: string): Dependency[] {
  const out: Dependency[] = [];
  const sections = text.split(/\n(?=\[)/);
  for (const section of sections) {
    const header = /^\s*\[([^\]]+)\]/.exec(section);
    if (header === null) continue;
    const h = header[1].trim();
    const dev = h === "dev-dependencies" || h === "build-dependencies";
    if (h !== "dependencies" && dev === false && h !== "workspace.dependencies") continue;
    for (const line of section.split(/\r?\n/).slice(1)) {
      const m = /^\s*([A-Za-z0-9_-]+)\s*=\s*(?:"([^"]*)"|\{[^}]*version\s*=\s*"([^"]*)")/.exec(line);
      if (m) out.push({ name: m[1], declared: m[2] ?? m[3] ?? "*", dev });
    }
  }
  return out;
}

function parseGoMod(text: string): Dependency[] {
  const out: Dependency[] = [];
  const push = (line: string) => {
    const m = /^\s*([^\s]+)\s+(v[^\s]+)(\s*\/\/\s*indirect)?/.exec(line);
    if (m && m[3] === undefined) out.push({ name: m[1], declared: m[2], dev: false });
  };
  for (const block of text.matchAll(/require\s*\(([\s\S]*?)\)/g)) {
    for (const line of block[1].split(/\r?\n/)) push(line);
  }
  for (const m of text.matchAll(/^require\s+([^\s(]+\s+v[^\s]+.*)$/gm)) push(m[1]);
  return out;
}

const LANGUAGE_ECOSYSTEM: Record<string, Ecosystem> = {
  JavaScript: "npm", TypeScript: "npm", Vue: "npm", Svelte: "npm", Astro: "npm",
  Python: "pypi", "Jupyter Notebook": "pypi", Rust: "cargo", Go: "go",
};

/** Chooses the manifest matching the primary language, else the first one present. */
export function selectManifest(blobs: Record<string, string | null>, primaryLanguage: string | null): Manifest | null {
  const parsed: Manifest[] = [];
  if (blobs.packageJson) parsed.push({ ecosystem: "npm", path: "package.json", dependencies: parsePackageJson(blobs.packageJson) });
  if (blobs.pyprojectToml || blobs.requirementsTxt) {
    const deps = [
      ...(blobs.pyprojectToml ? parsePyproject(blobs.pyprojectToml) : []),
      ...(blobs.requirementsTxt ? parseRequirements(blobs.requirementsTxt) : []),
    ];
    const seen = new Set<string>();
    const unique = deps.filter((d) => (seen.has(d.name) ? false : (seen.add(d.name), true)));
    parsed.push({ ecosystem: "pypi", path: blobs.pyprojectToml ? "pyproject.toml" : "requirements.txt", dependencies: unique });
  }
  if (blobs.cargoToml) parsed.push({ ecosystem: "cargo", path: "Cargo.toml", dependencies: parseCargoToml(blobs.cargoToml) });
  if (blobs.goMod) parsed.push({ ecosystem: "go", path: "go.mod", dependencies: parseGoMod(blobs.goMod) });
  if (parsed.length === 0) return null;
  const preferred = primaryLanguage ? LANGUAGE_ECOSYSTEM[primaryLanguage] : undefined;
  return parsed.find((m) => m.ecosystem === preferred) ?? parsed[0];
}

/** Parses the leading numeric version out of a spec such as "^18.2.0", "~=1.4" or "v0.9.1". */
export function parseVersion(spec: string): { major: number; minor: number; base: string } | null {
  const m = /(\d+)(?:\.(\d+))?(?:\.(\d+))?/.exec(spec);
  if (m === null) return null;
  const base = [m[1], m[2], m[3]].filter((x) => x !== undefined).join(".");
  return { major: Number(m[1]), minor: Number(m[2] ?? 0), base };
}

function isLocalSpec(spec: string): boolean {
  return /^(workspace:|file:|link:|portal:|git|github:|https?:|\.|\/)/.test(spec.trim()) || spec.includes("://");
}

function isFloatingSpec(spec: string): boolean {
  const s = spec.trim();
  return s === "" || s === "*" || s === "latest" || s === "x";
}

export interface PackageSummary {
  latest: string | null;
  lastPublishedAt: string | null;
  /** Stable versions with publish times. */
  versions: [string, string][];
}

/** A registry lookup either found the package, found it missing (404), or failed. */
type Lookup = { status: "found"; summary: PackageSummary } | { status: "missing" } | { status: "failed"; reason: string };

const registryCache = new LruCache<Lookup>(1000, 6 * 60 * 60 * 1000);
const registryFlight = new Map<string, Promise<Lookup>>();

const DEPS_DEV_SYSTEM: Record<Ecosystem, string> = { npm: "npm", pypi: "pypi", cargo: "cargo", go: "go" };

/** Base URL for registry facts; overridable for degraded-mode checks. */
function depsDevBaseUrl(): string {
  return (process.env.DEPS_DEV_BASE_URL ?? "https://api.deps.dev").replace(/\/$/, "");
}

interface DepsDevPackage {
  versions?: { versionKey: { version: string }; publishedAt?: string; isDefault?: boolean }[];
}

async function fetchPackageSummary(ecosystem: Ecosystem, name: string): Promise<Lookup> {
  const key = `${ecosystem}:${name}`;
  const hit = registryCache.get(key);
  if (hit !== undefined) return hit;
  return singleFlight(registryFlight, key, async () => {
    const url = `${depsDevBaseUrl()}/v3/systems/${DEPS_DEV_SYSTEM[ecosystem]}/packages/${encodeURIComponent(name)}`;
    const res = await safeFetchJson<DepsDevPackage>(url, { label: "deps.dev" });
    if (res.ok === false) {
      if (res.reason === "deps.dev 404") {
        const missing: Lookup = { status: "missing" };
        registryCache.set(key, missing);
        return missing;
      }
      return { status: "failed", reason: res.reason };
    }
    let latest: string | null = null;
    let lastPublishedAt: string | null = null;
    const stable: [string, string][] = [];
    for (const v of res.data.versions ?? []) {
      const ver = v.versionKey.version;
      if (v.isDefault) latest = ver;
      if (v.publishedAt) {
        if (lastPublishedAt === null || v.publishedAt > lastPublishedAt) lastPublishedAt = v.publishedAt;
        if (/-/.test(ver.replace(/^v/, "")) === false || ecosystem === "go") stable.push([ver, v.publishedAt]);
      }
    }
    const found: Lookup = { status: "found", summary: { latest, lastPublishedAt, versions: stable } };
    registryCache.set(key, found);
    return found;
  });
}

export type RangeKind = "exact" | "major" | "minor" | "any";

/** How far a declared spec lets the installed version float from its base version. */
export function rangeKind(spec: string, ecosystem: Ecosystem): RangeKind {
  const s = spec.trim();
  if (isFloatingSpec(s) || /^>/.test(s)) return "any";
  if (s.startsWith("^") || s.startsWith("~=")) return "major";
  if (s.startsWith("~")) return "minor";
  // Cargo treats a bare version as a caret requirement.
  if (ecosystem === "cargo" && /^\d/.test(s)) return "major";
  if (/^\d+(\.(x|\*))?$/i.test(s)) return "major";
  if (/^\d+\.\d+(\.(x|\*))?$/i.test(s)) return "minor";
  return "exact";
}

function versionParts(ver: string): [number, number] | null {
  const m = /^v?(\d+)(?:\.(\d+))?/.exec(ver);
  return m ? [Number(m[1]), Number(m[2] ?? 0)] : null;
}

/**
 * Publish time of the release a spec resolves to: the exact version for pins, the newest
 * release in the allowed major or minor line for ranges, the latest release for open ranges.
 */
export function publishedAtForSpec(summary: PackageSummary, spec: string, ecosystem: Ecosystem): string | null {
  const kind = rangeKind(spec, ecosystem);
  const parsed = parseVersion(spec);
  if (kind === "any" || parsed === null) {
    const latest = summary.latest?.replace(/^v/, "");
    const hit = summary.versions.find(([v]) => v.replace(/^v/, "") === latest);
    return hit ? hit[1] : summary.lastPublishedAt;
  }
  if (kind === "exact") {
    let earliest: string | null = null;
    for (const [ver, at] of summary.versions) {
      const v = ver.replace(/^v/, "");
      if (v === parsed.base) return at;
      if (v.startsWith(`${parsed.base}.`) && (earliest === null || at < earliest)) earliest = at;
    }
    return earliest;
  }
  // Caret on 0.x only floats within the minor line.
  const sameMinor = kind === "minor" || parsed.major === 0;
  let newest: string | null = null;
  for (const [ver, at] of summary.versions) {
    const parts = versionParts(ver);
    if (parts === null || parts[0] !== parsed.major) continue;
    if (sameMinor && parts[1] !== parsed.minor) continue;
    if (newest === null || at > newest) newest = at;
  }
  return newest;
}

/**
 * Exact registry version a spec resolves to, chosen from the versions deps.dev lists, so
 * the advisory lookup asks for a version that exists: the pinned version for exact specs,
 * the newest release in the allowed line for ranges, and the default version otherwise.
 */
export function resolveVersionForSpec(summary: PackageSummary, spec: string, ecosystem: Ecosystem): string | null {
  const kind = rangeKind(spec, ecosystem);
  const parsed = parseVersion(spec);
  if (kind === "any" || parsed === null) return summary.latest;
  if (kind === "exact") {
    let earliest: [string, string] | null = null;
    for (const [ver, at] of summary.versions) {
      const v = ver.replace(/^v/, "");
      if (v === parsed.base) return ver;
      if (v.startsWith(`${parsed.base}.`) && (earliest === null || at < earliest[1])) earliest = [ver, at];
    }
    return earliest ? earliest[0] : summary.latest;
  }
  const sameMinor = kind === "minor" || parsed.major === 0;
  let newest: [string, string] | null = null;
  for (const [ver, at] of summary.versions) {
    const parts = versionParts(ver);
    if (parts === null || parts[0] !== parsed.major) continue;
    if (sameMinor && parts[1] !== parsed.minor) continue;
    if (newest === null || at > newest[1]) newest = [ver, at];
  }
  return newest ? newest[0] : summary.latest;
}

/** Advisory count per exact version; a version's advisories change rarely, so a day is fine. */
const advisoryCache = new LruCache<number | null>(3000, 24 * 60 * 60 * 1000);

/**
 * Known advisories for one exact version, from deps.dev. Null when the lookup did not
 * answer (failure or unknown version); the security scorer then skips the advisory signal.
 */
async function fetchAdvisoryCount(ecosystem: Ecosystem, name: string, version: string): Promise<{ count: number | null; failure: string | null }> {
  const key = `${ecosystem}:${name}@${version}`;
  const hit = advisoryCache.get(key);
  if (hit !== undefined) return { count: hit, failure: null };
  const url = `${depsDevBaseUrl()}/v3/systems/${DEPS_DEV_SYSTEM[ecosystem]}/packages/${encodeURIComponent(name)}/versions/${encodeURIComponent(version)}`;
  const res = await safeFetchJson<{ advisoryKeys?: { id: string }[] }>(url, { label: "deps.dev" });
  if (res.ok === false) {
    if (res.reason === "deps.dev 404") {
      advisoryCache.set(key, null);
      return { count: null, failure: null };
    }
    return { count: null, failure: res.reason };
  }
  const count = Array.isArray(res.data.advisoryKeys) ? res.data.advisoryKeys.length : 0;
  advisoryCache.set(key, count);
  return { count, failure: null };
}

async function resolveRelease(
  ecosystem: Ecosystem,
  dep: Dependency,
): Promise<{ release: DependencyRelease; lookup: Lookup["status"]; failure: string | null; advisoryFailure: string | null }> {
  const lookup = await fetchPackageSummary(ecosystem, dep.name);
  const summary = lookup.status === "found" ? lookup.summary : null;
  const resolvedVersion = summary ? resolveVersionForSpec(summary, dep.declared, ecosystem) : null;
  const advisory = resolvedVersion ? await fetchAdvisoryCount(ecosystem, dep.name, resolvedVersion) : { count: null, failure: null };
  const latestParsed = summary?.latest ? parseVersion(summary.latest) : null;
  const floating = isFloatingSpec(dep.declared);
  const declaredParsed = floating ? latestParsed : parseVersion(dep.declared);
  const declaredPublishedAt = summary ? publishedAtForSpec(summary, dep.declared, ecosystem) : null;
  const release: DependencyRelease = {
    name: dep.name,
    declared: dep.declared,
    declaredMajor: declaredParsed?.major ?? null,
    declaredMinor: declaredParsed?.minor ?? null,
    latest: summary?.latest ?? null,
    latestMajor: latestParsed?.major ?? null,
    latestMinor: latestParsed?.minor ?? null,
    declaredPublishedAt,
    lastPublishedAt: summary?.lastPublishedAt ?? null,
    resolvedVersion,
    advisories: advisory.count,
  };
  return { release, lookup: lookup.status, failure: lookup.status === "failed" ? lookup.reason : null, advisoryFailure: advisory.failure };
}

/**
 * deps.dev counts as unavailable when any lookup failed (timeout, 5xx, unreachable), or
 * when every lookup came back 404. A single 404 among good answers is just a package the
 * registry does not index.
 */
export function registryFailure(results: { lookup: Lookup["status"]; failure: string | null }[]): string | null {
  const failed = results.find((r) => r.lookup === "failed");
  if (failed) return failed.failure;
  if (results.length > 0 && results.every((r) => r.lookup === "missing")) return "deps.dev 404";
  return null;
}

const TOP_DEPENDENCIES = 12;

function evenlySpaced<T>(items: T[], count: number): T[] {
  if (items.length <= count) return items;
  return Array.from({ length: count }, (_, i) => items[Math.floor((i * items.length) / count)]);
}

/**
 * Up to 12 dependencies: runtime first, then dev, each sorted by name and sampled evenly
 * across the list so one scope (say @babel/*) cannot fill every slot. Local and git specs skipped.
 */
export function selectTopDependencies(manifest: Manifest, frameworkName: string | null): Dependency[] {
  const usable = manifest.dependencies.filter((d) => isLocalSpec(d.declared) === false && d.name !== frameworkName);
  const runtime = usable.filter((d) => d.dev === false).sort((a, b) => byString(a.name, b.name));
  const dev = usable.filter((d) => d.dev).sort((a, b) => byString(a.name, b.name));
  const pickedRuntime = evenlySpaced(runtime, TOP_DEPENDENCIES);
  return [...pickedRuntime, ...evenlySpaced(dev, TOP_DEPENDENCIES - pickedRuntime.length)];
}

export function detectFramework(manifest: Manifest): Dependency | null {
  for (const name of FRAMEWORKS[manifest.ecosystem]) {
    const dep = manifest.dependencies.find((d) => d.name === name && isLocalSpec(d.declared) === false);
    if (dep) return dep;
  }
  return null;
}

/* ------------------------------------------------------------------------------------ */
/* Normalization                                                                         */
/* ------------------------------------------------------------------------------------ */

function commitAuthor(node: { author: { name: string | null; email: string | null; user: { login: string } | null } | null }): string {
  const a = node.author;
  if (a === null) return "unknown";
  if (a.user) return a.user.login.toLowerCase();
  if (a.email) return a.email.toLowerCase();
  return (a.name ?? "unknown").toLowerCase();
}

function blobText(repo: GqlRepo, alias: string): string | null {
  const b = repo[alias] as Blob | undefined;
  return b && typeof b.text === "string" ? b.text : null;
}

const STALE_ISSUE_DAYS = 180;
const DAY = 86_400_000;

/**
 * Commits in the 30 days before nowMs, from the most recent commits (newest first, at most
 * 30). When the oldest of them is outside the window the count is exact. When all of them
 * fall inside it, the window holds more than the sample, so the count is extrapolated from
 * the span they cover: 30 commits over 6 days reads as about 150 a month.
 */
export function commitsInWindow(dates: string[], nowMs: number, sample = 30): number {
  const windowStart = nowMs - 30 * DAY;
  const times = dates.map((d) => Date.parse(d)).filter((t) => Number.isFinite(t) && t <= nowMs);
  const inside = times.filter((t) => t >= windowStart);
  if (inside.length < sample || inside.length < times.length) return inside.length;
  const oldest = Math.min(...inside);
  const spanDays = Math.max(1, (nowMs - oldest) / DAY);
  return Math.round((inside.length * 30) / spanDays);
}

/** Mean of a list of [start, end] ISO pairs in the given unit; null when there are none. */
export function meanDuration(pairs: [string, string | null][], unitMs: number): number | null {
  const values = pairs
    .filter((p): p is [string, string] => typeof p[1] === "string")
    .map(([a, b]) => (Date.parse(b) - Date.parse(a)) / unitMs)
    .filter((v) => Number.isFinite(v) && v >= 0);
  return values.length === 0 ? null : values.reduce((x, y) => x + y, 0) / values.length;
}

/** Commit date of the newest commit that touched the lockfile, via REST. Null on any failure. */
async function fetchLockfileDate(owner: string, name: string, oid: string, path: string): Promise<string | null> {
  try {
    await checkRateLimit("core");
    const url = `${API}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/commits?sha=${oid}&path=${encodeURIComponent(path)}&per_page=1`;
    const res = await conditionalGet(url, {
      headers: { ...authHeaders(), Accept: "application/vnd.github+json" },
      // Keyed by commit SHA, so the answer is immutable.
      freshMs: 6 * 60 * 60 * 1000,
      onResponse: (r) => recordRateHeaders(r.headers),
      timeoutMs: 5000,
    });
    if (res.status !== 200) return null;
    const json = JSON.parse(res.body) as { commit?: { committer?: { date?: string }; author?: { date?: string } } }[];
    return json[0]?.commit?.committer?.date ?? json[0]?.commit?.author?.date ?? null;
  } catch (err) {
    if (err instanceof RateLimitError || err instanceof ConfigError) throw err;
    return null;
  }
}

/** What either GitHub path learns before the shared registry, sample and avatar lookups. */
interface CoreFacts {
  source: DataSource;
  owner: string;
  name: string;
  fullName: string;
  createdAt: string | null;
  pushedAt: string | null;
  stars: number;
  forks: number;
  primaryLanguage: string | null;
  license: string | null;
  securityPolicyEnabled: boolean | null;
  isArchived: boolean;
  diskUsageKb: number;
  hasDiscussions: boolean;
  discussionCount: number | null;
  languages: LanguageShare[];
  commits: CommitInfo[];
  commitsLast30Days: number;
  openIssueCount: number;
  closedIssueCount: number;
  meanIssueCloseDays: number | null;
  staleOpenIssueCount: number;
  meanPrMergeHours: number | null;
  releases: ReleaseInfo[];
  releaseCount: number | null;
  tags: string[];
  tagCount: number | null;
  mergedPrs: PullInfo[];
  mergedPrCount: number | null;
  closedUnmergedPrCount: number | null;
  openPrCount: number | null;
  oid: string | null;
  files: RepoFile[];
  treeTruncated: boolean;
  readme: string | null;
  workflows: Workflow[];
  /** Manifest texts keyed by MANIFEST_PATHS alias. */
  blobs: Record<string, string | null>;
  degraded: string[];
  notScored: GenreId[];
}

/** Lockfile, registry facts, raw samples and the avatar, then degraded-mode bookkeeping. */
async function assembleRepoData(core: CoreFacts, avatarPromise: Promise<{ uri: string | null; failure: string | null }>): Promise<RepoData> {
  const manifest = selectManifest(core.blobs, core.primaryLanguage);
  const rootFiles = new Set(core.files.filter((f) => f.path.includes("/") === false).map((f) => f.path));
  const presentLocks = LOCKFILES.filter((l) => rootFiles.has(l.path));
  const lockChoice =
    presentLocks.find((l) => manifest !== null && l.ecosystem === manifest.ecosystem) ?? (manifest === null ? presentLocks[0] : undefined);

  const frameworkDep = manifest ? detectFramework(manifest) : null;
  const topDeps = manifest ? selectTopDependencies(manifest, frameworkDep?.name ?? null) : [];
  const oid = core.oid;
  const [depResults, frameworkResult, sampleResult, avatar, lockDate] = await Promise.all([
    manifest ? Promise.all(topDeps.map((d) => resolveRelease(manifest.ecosystem, d))) : Promise.resolve([]),
    manifest && frameworkDep ? resolveRelease(manifest.ecosystem, frameworkDep) : Promise.resolve(null),
    oid ? fetchSourceSamples(core.owner, core.name, oid, core.files) : Promise.resolve({ samples: [] as SourceSample[], failure: null }),
    avatarPromise,
    lockChoice && oid ? fetchLockfileDate(core.owner, core.name, oid, lockChoice.path) : Promise.resolve(null),
  ]);
  const lockfile: Lockfile | null = lockChoice ? { path: lockChoice.path, lastCommitAt: lockDate } : null;

  // Degraded mode: a genre whose input failed is reported as not scored (50).
  const degraded = [...core.degraded];
  const notScored = new Set<GenreId>(core.notScored);
  const registry = registryFailure([...depResults, ...(frameworkResult ? [frameworkResult] : [])]);
  if (registry) {
    degraded.push(registry);
    notScored.add("tooling-currency");
  }
  if (sampleResult.failure) {
    degraded.push(sampleResult.failure);
    notScored.add("maintainability");
  }
  // A failed advisory lookup drops only the advisory signal from security posture.
  const advisoryFailure = registry ? null : ([...depResults, ...(frameworkResult ? [frameworkResult] : [])].find((r) => r.advisoryFailure)?.advisoryFailure ?? null);
  if (advisoryFailure) degraded.push(`${advisoryFailure} on advisories`);
  if (avatar.failure) degraded.push(avatar.failure);

  return {
    owner: core.owner,
    name: core.name,
    fullName: core.fullName,
    avatarDataUri: avatar.uri,
    createdAt: core.createdAt,
    pushedAt: core.pushedAt,
    stars: core.stars,
    forks: core.forks,
    primaryLanguage: core.primaryLanguage,
    license: core.license,
    securityPolicyEnabled: core.securityPolicyEnabled,
    isArchived: core.isArchived,
    diskUsageKb: core.diskUsageKb,
    hasDiscussions: core.hasDiscussions,
    discussionCount: core.discussionCount,
    languages: core.languages,
    commits: core.commits,
    commitsLast30Days: core.commitsLast30Days,
    openIssueCount: core.openIssueCount,
    closedIssueCount: core.closedIssueCount,
    meanIssueCloseDays: core.meanIssueCloseDays,
    staleOpenIssueCount: core.staleOpenIssueCount,
    meanPrMergeHours: core.meanPrMergeHours,
    releases: core.releases,
    releaseCount: core.releaseCount,
    tags: core.tags,
    tagCount: core.tagCount,
    mergedPrs: core.mergedPrs,
    mergedPrCount: core.mergedPrCount,
    closedUnmergedPrCount: core.closedUnmergedPrCount,
    openPrCount: core.openPrCount,
    headOid: core.oid,
    files: core.files,
    treeTruncated: core.treeTruncated,
    readme: core.readme,
    workflows: core.workflows,
    rootConfigs: [
      { path: "package.json", content: core.blobs.packageJson ?? null },
      { path: "pyproject.toml", content: core.blobs.pyprojectToml ?? null },
    ].filter((c): c is { path: string; content: string } => typeof c.content === "string"),
    manifest,
    lockfile,
    dependencyReleases: registry ? [] : depResults.map((r) => r.release),
    framework: registry ? null : (frameworkResult?.release ?? null),
    sourceSamples: sampleResult.samples,
    degraded,
    notScored: GENRE_IDS.filter((id) => notScored.has(id)),
    unavailable: false,
    source: core.source,
  };
}

/** Canonical standard genre order, for not-scored lists. */
export const GENRE_IDS: GenreId[] = [...STANDARD_GENRE_IDS];

/**
 * GraphQL path: one batched query, one REST tree call, then the shared lookups. Throws
 * GraphqlUnavailableError when the query fails so fetchRepoDataWithFallback can use REST.
 */
export async function fetchRepoData(owner: string, name: string, nowMs: number = Date.now()): Promise<RepoData> {
  // The tree does not depend on the query's answer, so both run at once.
  const treePromise = fetchTree(owner, name, "HEAD");
  treePromise.catch(() => undefined);
  const repo = await fetchRepoGraphql(owner, name);
  const realOwner = repo.owner.login;
  const realName = repo.name;
  const head = repo.defaultBranchRef?.target ?? null;
  const oid = head && typeof head.oid === "string" ? head.oid : null;

  const avatarPromise = fetchAvatarDataUri(repo.owner.avatarUrl);
  const { files, truncated } = oid ? await treePromise : { files: [] as RepoFile[], truncated: false };

  const blobs: Record<string, string | null> = {};
  for (const m of MANIFEST_PATHS) blobs[m.alias] = blobText(repo, m.alias);
  let readme: string | null = null;
  for (let i = 0; i < README_PATHS.length && readme === null; i++) readme = blobText(repo, `readme${i}`);

  const staleCutoff = nowMs - STALE_ISSUE_DAYS * DAY;
  return assembleRepoData(
    {
      source: "graphql",
      owner: realOwner,
      name: realName,
      fullName: repo.nameWithOwner,
      createdAt: repo.createdAt,
      pushedAt: repo.pushedAt,
      stars: repo.stargazerCount,
      forks: repo.forkCount,
      primaryLanguage: repo.primaryLanguage?.name ?? null,
      license: repo.licenseInfo ? (repo.licenseInfo.spdxId ?? repo.licenseInfo.name) : null,
      securityPolicyEnabled: typeof repo.isSecurityPolicyEnabled === "boolean" ? repo.isSecurityPolicyEnabled : null,
      isArchived: repo.isArchived,
      diskUsageKb: repo.diskUsage ?? 0,
      hasDiscussions: repo.hasDiscussionsEnabled,
      discussionCount: repo.discussions?.totalCount ?? 0,
      languages: (repo.languages?.edges ?? []).map((e) => ({ name: e.node.name, bytes: e.size })),
      commits: (head?.recent?.nodes ?? []).map((n) => ({
        date: n.committedDate,
        author: commitAuthor(n),
        message: n.message ?? "",
        additions: typeof n.additions === "number" ? n.additions : null,
        deletions: typeof n.deletions === "number" ? n.deletions : null,
      })),
      commitsLast30Days: commitsInWindow((head?.recent?.nodes ?? []).map((n) => n.committedDate), nowMs),
      openIssueCount: repo.openIssues.totalCount,
      closedIssueCount: repo.closedIssues.totalCount,
      meanIssueCloseDays: meanDuration(repo.closedIssues.nodes.map((n) => [n.createdAt, n.closedAt]), DAY),
      staleOpenIssueCount: repo.staleIssues.nodes.filter((n) => Date.parse(n.updatedAt) < staleCutoff).length,
      meanPrMergeHours: meanDuration(repo.mergedPrs.nodes.map((n) => [n.createdAt, n.mergedAt]), 3_600_000),
      releases: (repo.releases?.nodes ?? []).map((r) => ({ tag: r.tagName, publishedAt: r.publishedAt, prerelease: r.isPrerelease })),
      releaseCount: repo.releases?.totalCount ?? null,
      tags: (repo.tags?.nodes ?? []).map((t) => t.name),
      tagCount: repo.tags?.totalCount ?? null,
      mergedPrs: repo.mergedPrs.nodes.map((n) => ({ authorAssociation: n.authorAssociation ?? null, reviews: n.reviews?.totalCount ?? null })),
      mergedPrCount: repo.mergedPrs.totalCount ?? null,
      closedUnmergedPrCount: repo.closedPrs?.totalCount ?? null,
      openPrCount: repo.openPrs?.totalCount ?? null,
      oid,
      files,
      treeTruncated: truncated,
      readme,
      workflows: (repo.workflows?.entries ?? [])
        .filter((e) => /\.ya?ml$/i.test(e.name))
        .map((e) => ({ name: e.name, content: e.object?.text ?? "" }))
        .sort((a, b) => byString(a.name, b.name)),
      blobs,
      degraded: [],
      notScored: [],
    },
    avatarPromise,
  );
}

/* ------------------------------------------------------------------------------------ */
/* REST fallback                                                                         */
/* ------------------------------------------------------------------------------------ */

/** A REST call in the fallback path did not answer; the card then renders as unavailable. */
class RestUnavailableError extends UpstreamError {
  readonly reason: string;
  constructor(reason: string) {
    super();
    this.name = "RestUnavailableError";
    this.reason = reason;
  }
}

/** GET a GitHub REST resource with ETag caching. 404 and 409 come back as null bodies. */
async function restJson<T>(path: string, resource: Resource): Promise<{ status: number; json: T | null }> {
  await checkRateLimit(resource);
  let res;
  try {
    res = await conditionalGet(`${API}${path}`, {
      headers: { ...authHeaders(), Accept: "application/vnd.github+json" },
      freshMs: 5 * 60 * 1000,
      onResponse: (r) => recordRateHeaders(r.headers),
      timeoutMs: 8000,
    });
  } catch (err) {
    const name = (err as { name?: string } | null)?.name;
    throw new RestUnavailableError(name === "TimeoutError" || name === "AbortError" ? "GitHub REST timeout" : "GitHub REST unreachable");
  }
  if (res.status === 401) throw new ConfigError(MESSAGES.badToken);
  if (res.status === 403 || res.status === 429) {
    if (res.headers["x-ratelimit-remaining"] === "0") throw new RateLimitError(Number(res.headers["x-ratelimit-reset"]) * 1000);
    throw new RestUnavailableError(`GitHub REST ${res.status}`);
  }
  if (res.status === 404 || res.status === 409) return { status: res.status, json: null };
  if (res.status !== 200) throw new RestUnavailableError(`GitHub REST ${res.status}`);
  try {
    return { status: 200, json: JSON.parse(res.body) as T };
  } catch {
    throw new RestUnavailableError("GitHub REST bad json");
  }
}

/** Issue count from the search API; null (and a degraded reason) when search refuses. */
async function searchCount(query: string, degraded: string[]): Promise<number | null> {
  try {
    const res = await restJson<{ total_count?: number }>(`/search/issues?q=${encodeURIComponent(query)}&per_page=1`, "search");
    return typeof res.json?.total_count === "number" ? res.json.total_count : null;
  } catch (err) {
    if (err instanceof ConfigError) throw err;
    degraded.push(err instanceof RestUnavailableError ? err.reason.replace("REST", "search") : "GitHub search rate limit");
    return null;
  }
}

/** One raw file at a commit, through safeFetch and the sample cache. */
async function rawFile(owner: string, name: string, oid: string, path: string): Promise<{ text: string | null; failure: string | null }> {
  const encoded = path.split("/").map(encodeURIComponent).join("/");
  const url = `${rawBaseUrl()}/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/${oid}/${encoded}`;
  const hit = sampleCache.get(url);
  if (hit !== undefined) return { text: hit, failure: null };
  const res = await safeFetchText(url, { label: "raw.githubusercontent" });
  if (res.ok === false) return { text: null, failure: res.reason };
  sampleCache.set(url, res.data);
  return { text: res.data, failure: null };
}

interface RestRepo {
  name: string;
  full_name: string;
  private: boolean;
  owner: { login: string; avatar_url: string };
  created_at: string | null;
  pushed_at: string | null;
  stargazers_count: number;
  forks_count: number;
  archived: boolean;
  size: number;
  has_discussions?: boolean;
  language: string | null;
  license: { spdx_id: string | null; name: string } | null;
}

interface RestCommit {
  sha: string;
  commit: { message?: string; author?: { name?: string; email?: string; date?: string } | null; committer?: { date?: string } | null };
  author: { login: string } | null;
}

/**
 * REST-only path: repo metadata, the last 30 commits, languages, issue counts from the
 * search API, the tree, and README, manifests and workflows from raw.githubusercontent.
 * REST has no cheap mean close time, merge time or discussion count; those come back null
 * and the genres that read them reweight their other parts.
 */
export async function fetchRepoDataViaRest(owner: string, name: string, nowMs: number, graphqlReason: string): Promise<RepoData> {
  const base = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`;
  const degraded: string[] = [graphqlReason];
  const notScored: GenreId[] = [];
  const slug = `${owner}/${name}`;
  const staleDate = new Date(nowMs - STALE_ISSUE_DAYS * DAY).toISOString().slice(0, 10);

  const treePromise = fetchTree(owner, name, "HEAD");
  treePromise.catch(() => undefined);
  const [repoRes, commitsRes, langRes, releasesRes, tagsRes, open, closed, stale] = await Promise.all([
    restJson<RestRepo>(base, "core"),
    restJson<RestCommit[]>(`${base}/commits?per_page=30`, "core"),
    restJson<Record<string, number>>(`${base}/languages`, "core"),
    restJson<{ tag_name: string; published_at: string | null; prerelease: boolean }[]>(`${base}/releases?per_page=20`, "core"),
    restJson<{ name: string }[]>(`${base}/tags?per_page=30`, "core"),
    searchCount(`repo:${slug} type:issue state:open`, degraded),
    searchCount(`repo:${slug} type:issue state:closed`, degraded),
    searchCount(`repo:${slug} type:issue state:open updated:<${staleDate}`, degraded),
  ]);
  const repo = repoRes.json;
  if (repo === null || repo.private) throw new NotFoundError();

  const commits: CommitInfo[] = (commitsRes.json ?? []).map((c) => ({
    date: c.commit.committer?.date ?? c.commit.author?.date ?? "",
    author: c.author?.login?.toLowerCase() ?? c.commit.author?.email?.toLowerCase() ?? c.commit.author?.name?.toLowerCase() ?? "unknown",
    message: c.commit.message ?? "",
    additions: null,
    deletions: null,
  }));
  const releases: ReleaseInfo[] = (releasesRes.json ?? []).map((r) => ({ tag: r.tag_name, publishedAt: r.published_at, prerelease: r.prerelease }));
  const tags = (tagsRes.json ?? []).map((t) => t.name);
  const oid = commitsRes.json?.[0]?.sha ?? null;
  const realOwner = repo.owner.login;
  const realName = repo.name;
  const avatarPromise = fetchAvatarDataUri(repo.owner.avatar_url);
  const { files, truncated } = oid ? await treePromise : { files: [] as RepoFile[], truncated: false };

  const paths = new Set(files.map((f) => f.path));
  const readmePath = README_PATHS.find((p) => paths.has(p)) ?? null;
  const manifestPaths = MANIFEST_PATHS.filter((m) => paths.has(m.path));
  const workflowPaths = files
    .map((f) => f.path)
    .filter((p) => /^\.github\/workflows\/[^/]+\.ya?ml$/i.test(p))
    .slice(0, 20);

  const blobs: Record<string, string | null> = {};
  for (const m of MANIFEST_PATHS) blobs[m.alias] = null;
  let readme: string | null = null;
  const workflows: Workflow[] = [];
  if (oid) {
    const [readmeRes, manifestRes, workflowRes] = await Promise.all([
      readmePath ? rawFile(realOwner, realName, oid, readmePath) : Promise.resolve({ text: null, failure: null }),
      Promise.all(manifestPaths.map((m) => rawFile(realOwner, realName, oid, m.path))),
      Promise.all(workflowPaths.map((p) => rawFile(realOwner, realName, oid, p))),
    ]);
    readme = readmeRes.text;
    manifestPaths.forEach((m, i) => (blobs[m.alias] = manifestRes[i].text));
    workflowPaths.forEach((p, i) => {
      const text = workflowRes[i].text;
      if (text !== null) workflows.push({ name: p.slice(p.lastIndexOf("/") + 1), content: text });
    });
    // The tree says these files exist, so a failed read leaves the genres that need them unmeasured.
    const fail = (failure: string | null, genres: GenreId[]) => {
      if (failure === null) return;
      degraded.push(failure);
      notScored.push(...genres);
    };
    fail(readmeRes.failure, ["doc-gospel", "pattern-originality"]);
    fail(manifestRes.find((r) => r.failure)?.failure ?? null, ["tooling-currency"]);
    fail(workflowRes.find((r) => r.failure)?.failure ?? null, ["test-signal", "security-posture"]);
  }

  return assembleRepoData(
    {
      source: "rest",
      owner: realOwner,
      name: realName,
      fullName: repo.full_name,
      createdAt: repo.created_at,
      pushedAt: repo.pushed_at,
      stars: repo.stargazers_count,
      forks: repo.forks_count,
      primaryLanguage: repo.language,
      license: repo.license ? (repo.license.spdx_id && repo.license.spdx_id !== "NOASSERTION" ? repo.license.spdx_id : repo.license.name) : null,
      securityPolicyEnabled: null,
      isArchived: repo.archived,
      diskUsageKb: repo.size ?? 0,
      hasDiscussions: repo.has_discussions === true,
      discussionCount: null,
      languages: Object.entries(langRes.json ?? {})
        .map(([lang, bytes]) => ({ name: lang, bytes }))
        .sort((a, b) => b.bytes - a.bytes || byString(a.name, b.name))
        .slice(0, 20),
      commits,
      commitsLast30Days: commitsInWindow(commits.map((c) => c.date), nowMs),
      openIssueCount: open ?? 0,
      closedIssueCount: closed ?? 0,
      meanIssueCloseDays: null,
      staleOpenIssueCount: stale ?? 0,
      meanPrMergeHours: null,
      // REST lists at most one page; counts are lower bounds when the page is full.
      releases,
      releaseCount: releasesRes.json ? releases.length : null,
      tags,
      tagCount: tagsRes.json ? tags.length : null,
      mergedPrs: [],
      mergedPrCount: null,
      closedUnmergedPrCount: null,
      openPrCount: null,
      oid,
      files,
      treeTruncated: truncated,
      readme,
      workflows: workflows.sort((a, b) => byString(a.name, b.name)),
      blobs,
      degraded,
      notScored,
    },
    avatarPromise,
  );
}

/**
 * RepoData for a repo GitHub would not describe through either path. Every genre is not
 * scored; the card says GitHub request failed instead of showing an error page.
 */
export function unavailableRepoData(owner: string, name: string, reasons: string[]): RepoData {
  return {
    owner,
    name,
    fullName: `${owner}/${name}`,
    avatarDataUri: null,
    createdAt: null,
    pushedAt: null,
    stars: 0,
    forks: 0,
    primaryLanguage: null,
    license: null,
    securityPolicyEnabled: null,
    isArchived: false,
    diskUsageKb: 0,
    hasDiscussions: false,
    discussionCount: null,
    languages: [],
    commits: [],
    commitsLast30Days: 0,
    openIssueCount: 0,
    closedIssueCount: 0,
    meanIssueCloseDays: null,
    staleOpenIssueCount: 0,
    meanPrMergeHours: null,
    releases: [],
    releaseCount: null,
    tags: [],
    tagCount: null,
    mergedPrs: [],
    mergedPrCount: null,
    closedUnmergedPrCount: null,
    openPrCount: null,
    headOid: null,
    files: [],
    treeTruncated: false,
    readme: null,
    workflows: [],
    rootConfigs: [],
    manifest: null,
    lockfile: null,
    dependencyReleases: [],
    framework: null,
    sourceSamples: [],
    degraded: [...new Set(reasons)],
    notScored: [...GENRE_IDS],
    unavailable: true,
    source: "none",
  };
}

/**
 * Entry point for the card: the GraphQL path first, the REST path when GraphQL fails, and
 * an unavailable RepoData when both fail. Missing repos, bad tokens and rate limits are
 * not failures of a path: they throw their typed errors as before.
 */
export async function fetchRepoDataWithFallback(slug: string, nowMs: number = Date.now()): Promise<RepoData> {
  const { owner, repo } = parseRepoInput(slug);
  let graphqlReason: string;
  try {
    return await fetchRepoData(owner, repo, nowMs);
  } catch (err) {
    if (err instanceof GraphqlUnavailableError) graphqlReason = err.reason;
    else if (err instanceof UpstreamError) graphqlReason = "GitHub request failed";
    else throw err;
  }
  try {
    return await fetchRepoDataViaRest(owner, repo, nowMs, graphqlReason);
  } catch (err) {
    if (err instanceof NotFoundError || err instanceof RateLimitError || err instanceof ConfigError || err instanceof InvalidInputError) throw err;
    const restReason = err instanceof RestUnavailableError ? err.reason : "GitHub REST failed";
    return unavailableRepoData(owner, repo, [graphqlReason, restReason]);
  }
}

/** Test hook: drop every in-process cache and rate limit snapshot. */
export function resetDataCachesForTest(): void {
  graphqlCache.clear();
  registryCache.clear();
  avatarCache.clear();
  sampleCache.clear();
  advisoryCache.clear();
  rateState.core = undefined;
  rateState.graphql = undefined;
  rateState.search = undefined;
}
