import { vi } from "vitest";
import { solidPngDataUri } from "./fixtures";

/** How a mocked outside host answers. */
export type HostMode = "ok" | "500" | "timeout" | "404";

/** How GitHub's GraphQL endpoint answers. */
export type GraphqlMode = "ok" | "502" | "timeout" | "nodelimit";
/** How GitHub's REST endpoints (repo, commits, languages, search, tree) answer. */
export type RestMode = "ok" | "502" | "timeout";

export interface MockPlan {
  depsDev: HostMode;
  raw: HostMode;
  avatar: HostMode;
  graphql?: GraphqlMode;
  rest?: RestMode;
  /** GET /rate_limit; "timeout" throws as a slow network would. */
  rateLimit?: "ok" | "timeout";
}

const DAY = 86_400_000;
const iso = (daysAgo: number) => new Date(Date.UTC(2026, 11, 5) - daysAgo * DAY).toISOString();
const OID = "0123456789abcdef0123456789abcdef01234567";

function graphqlRepo(owner: string, name: string) {
  return {
    name,
    nameWithOwner: `${owner}/${name}`,
    createdAt: iso(800),
    pushedAt: iso(2),
    stargazerCount: 420,
    forkCount: 40,
    isArchived: false,
    isPrivate: false,
    diskUsage: 900,
    hasDiscussionsEnabled: false,
    owner: { login: owner, avatarUrl: `https://avatars.githubusercontent.com/u/1?s=160&v=4&o=${owner}` },
    primaryLanguage: { name: "TypeScript" },
    licenseInfo: { spdxId: "MIT", name: "MIT License" },
    languages: { totalSize: 10000, edges: [{ size: 9000, node: { name: "TypeScript" } }, { size: 1000, node: { name: "CSS" } }] },
    discussions: { totalCount: 0 },
    openIssues: { totalCount: 3 },
    staleIssues: { nodes: [{ updatedAt: iso(400) }, { updatedAt: iso(20) }, { updatedAt: iso(5) }] },
    closedIssues: { totalCount: 10, nodes: [{ createdAt: iso(30), closedAt: iso(25) }] },
    mergedPrs: { nodes: [{ createdAt: iso(10), mergedAt: iso(9) }] },
    defaultBranchRef: {
      target: {
        oid: OID,
        recent: {
          nodes: Array.from({ length: 30 }, (_, i) => ({ committedDate: iso(i * 3), author: { name: "x", email: null, user: { login: i % 2 ? "ann" : "bob" } } })),
        },
      },
    },
    readme0: { text: "# mocked\n\nDoes a thing.\n\n```\nnpm i mocked\n```\n" },
    packageJson: { text: JSON.stringify({ dependencies: { react: "^19.0.0", zod: "^3.23.0" }, devDependencies: { vitest: "^4.0.0" } }) },
    workflows: null,
  };
}

/** REST shapes for the fallback path. */
function restRepo(owner: string, name: string) {
  return {
    name,
    full_name: `${owner}/${name}`,
    private: false,
    owner: { login: owner, avatar_url: `https://avatars.githubusercontent.com/u/1?v=4&o=${owner}` },
    created_at: iso(800),
    pushed_at: iso(2),
    stargazers_count: 420,
    forks_count: 40,
    archived: false,
    size: 900,
    has_discussions: false,
    language: "TypeScript",
    license: { spdx_id: "MIT", name: "MIT License" },
  };
}

const REST_COMMITS = Array.from({ length: 30 }, (_, i) => ({
  sha: i === 0 ? OID : `${String(i).padStart(2, "0")}${OID.slice(2)}`,
  commit: { author: { name: "x", email: "x@example.com", date: iso(i * 3) }, committer: { date: iso(i * 3) } },
  author: { login: i % 2 ? "ann" : "bob" },
}));

const RAW_FILES: Record<string, string> = {
  "README.md": "# mocked\n\nDoes a thing.\n\n```\nnpm i mocked\n```\n",
  "package.json": JSON.stringify({ dependencies: { react: "^19.0.0", zod: "^3.23.0" }, devDependencies: { vitest: "^4.0.0" } }),
};

const TREE = {
  truncated: false,
  tree: [
    { path: "README.md", type: "blob", size: 600 },
    { path: "package.json", type: "blob", size: 300 },
    { path: "package-lock.json", type: "blob", size: 9000 },
    { path: "src/alpha.ts", type: "blob", size: 900 },
    { path: "src/beta.ts", type: "blob", size: 1200 },
    { path: "src/alpha.test.ts", type: "blob", size: 400 },
  ],
};

function depsDevPackage(name: string) {
  return {
    packageKey: { system: "NPM", name },
    versions: [
      { versionKey: { version: "3.23.0" }, publishedAt: iso(500), isDefault: false },
      { versionKey: { version: "4.0.0" }, publishedAt: iso(120), isDefault: false },
      { versionKey: { version: "19.0.0" }, publishedAt: iso(300), isDefault: false },
      { versionKey: { version: "19.2.0" }, publishedAt: iso(30), isDefault: true },
    ],
  };
}

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
}

function failure(mode: HostMode): Response {
  if (mode === "timeout") throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
  return new Response("upstream says no", { status: mode === "500" ? 500 : 404 });
}

const PNG_BYTES = Buffer.from(solidPngDataUri(8).split(",")[1], "base64");

/**
 * Replaces global fetch with a router: GitHub API calls get canned answers, the three
 * outside hosts answer according to the plan. Returns the list of requested URLs.
 */
export function installFetchMock(plan: MockPlan): { calls: string[] } {
  const calls: string[] = [];
  const graphql = plan.graphql ?? "ok";
  const rest = plan.rest ?? "ok";
  vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    calls.push(url);
    const u = new URL(url);
    if (u.hostname === "api.github.com") {
      const rl = { "x-ratelimit-limit": "5000", "x-ratelimit-remaining": "4999", "x-ratelimit-reset": "9999999999" };
      if (u.pathname === "/rate_limit") {
        if (plan.rateLimit === "timeout") throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
        const r = { limit: 5000, remaining: 4999, reset: 9999999999 };
        return json({ resources: { core: r, graphql: r } });
      }
      if (u.pathname === "/graphql") {
        if (graphql === "502") return new Response("<html>502 Bad Gateway</html>", { status: 502 });
        if (graphql === "timeout") throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
        if (graphql === "nodelimit") {
          return json({ errors: [{ type: "MAX_NODE_LIMIT_EXCEEDED", message: "This query requests up to 600,000 possible nodes which exceeds the maximum limit of 500,000." }] }, 200, rl);
        }
        const vars = JSON.parse(String(init?.body)).variables as { owner: string; name: string };
        return json(
          { data: { rateLimit: { cost: 1, limit: 5000, remaining: 4999, resetAt: "2286-11-20T17:46:39Z" }, repository: graphqlRepo(vars.owner, vars.name) } },
          200,
          { ...rl, "x-ratelimit-resource": "graphql" },
        );
      }
      const core = { ...rl, "x-ratelimit-resource": "core" };
      // The lockfile lookup runs in both paths; it is a commits call filtered by path.
      if (u.pathname.endsWith("/commits") && u.searchParams.has("path")) {
        return json([{ sha: OID, commit: { committer: { date: iso(15) }, author: { date: iso(15) } } }], 200, core);
      }
      if (rest === "502") return new Response("<html>502</html>", { status: 502 });
      if (rest === "timeout") throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
      if (u.pathname.includes("/git/trees/")) return json(TREE, 200, { ...core, etag: '"tree"' });
      if (u.pathname === "/search/issues") {
        const q = u.searchParams.get("q") ?? "";
        const total = q.includes("updated:<") ? 1 : q.includes("state:open") ? 3 : 10;
        return json({ total_count: total, items: [] }, 200, { ...rl, "x-ratelimit-resource": "search", "x-ratelimit-limit": "30", "x-ratelimit-remaining": "29" });
      }
      const m = /^\/repos\/([^/]+)\/([^/]+)(\/commits|\/languages)?$/.exec(u.pathname);
      if (m) {
        if (m[3] === "/commits") return json(REST_COMMITS, 200, core);
        if (m[3] === "/languages") return json({ TypeScript: 9000, CSS: 1000 }, 200, core);
        return json(restRepo(decodeURIComponent(m[1]), decodeURIComponent(m[2])), 200, core);
      }
      return new Response("not mocked", { status: 404 });
    }
    if (u.hostname === "api.deps.dev") {
      if (plan.depsDev !== "ok") return failure(plan.depsDev);
      const versionMatch = /\/packages\/([^/]+)\/versions\/([^/]+)$/.exec(u.pathname);
      if (versionMatch) {
        // zod carries one advisory at every version, so advisory counting is visible in tests.
        const pkg = decodeURIComponent(versionMatch[1]);
        return json({ versionKey: { version: decodeURIComponent(versionMatch[2]) }, advisoryKeys: pkg === "zod" ? [{ id: "GHSA-mock-0001" }] : [] });
      }
      return json(depsDevPackage(decodeURIComponent(u.pathname.split("/").pop() ?? "")));
    }
    if (u.hostname === "raw.githubusercontent.com") {
      if (plan.raw !== "ok") return failure(plan.raw);
      const file = u.pathname.split("/").slice(4).join("/");
      if (RAW_FILES[file] !== undefined) return new Response(RAW_FILES[file], { status: 200 });
      return new Response("export function alpha(n: number) {\n  // TODO: tidy\n  return n + 1;\n}\n", { status: 200 });
    }
    if (u.hostname === "avatars.githubusercontent.com") {
      if (plan.avatar !== "ok") return failure(plan.avatar);
      return new Response(PNG_BYTES, { status: 200, headers: { "content-type": "image/png" } });
    }
    return new Response("not mocked", { status: 404 });
  });
  return { calls };
}
