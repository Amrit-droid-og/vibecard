import zlib from "node:zlib";
import type { CardInput, DependencyRelease, RepoData, RepoFile } from "@/lib/types";

/** Reference time for every fixture: 2026-12-05T00:00:00Z. */
export const NOW = Date.UTC(2026, 11, 5);
const DAY = 86_400_000;

export function iso(daysAgo: number): string {
  return new Date(NOW - daysAgo * DAY).toISOString();
}

function release(name: string, declared: string, declaredMajor: number, latestMajor: number, declaredAgeDays: number, lastPublishDaysAgo: number): DependencyRelease {
  return {
    name,
    declared,
    declaredMajor,
    declaredMinor: 0,
    latest: `${latestMajor}.0.0`,
    latestMajor,
    latestMinor: 0,
    declaredPublishedAt: iso(declaredAgeDays),
    lastPublishedAt: iso(lastPublishDaysAgo),
    resolvedVersion: `${declaredMajor}.0.0`,
    advisories: 0,
  };
}

function base(): RepoData {
  return {
    owner: "acme",
    name: "widget",
    fullName: "acme/widget",
    avatarDataUri: null,
    createdAt: iso(400),
    pushedAt: null,
    stars: 0,
    forks: 0,
    primaryLanguage: null,
    license: null,
    securityPolicyEnabled: null,
    isArchived: false,
    diskUsageKb: 0,
    hasDiscussions: false,
    discussionCount: 0,
    languages: [],
    commits: [],
    commitsLast30Days: 0,
    openIssueCount: 0,
    closedIssueCount: 0,
    meanIssueCloseDays: null,
    staleOpenIssueCount: 0,
    meanPrMergeHours: null,
    releases: [],
    releaseCount: 0,
    tags: [],
    tagCount: 0,
    mergedPrs: [],
    mergedPrCount: 0,
    closedUnmergedPrCount: 0,
    openPrCount: 0,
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
    degraded: [],
    notScored: [],
    unavailable: false,
    source: "graphql",
  };
}

/** Empty repo: zero commits, zero issues, zero stars, no files, no manifest, no lockfile. */
export function zeroDataFixture(): RepoData {
  return base();
}

function files(paths: [string, number][]): RepoFile[] {
  return paths.map(([path, size]) => ({ path, size })).sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

const SAMPLE_TS = [
  "import { thing } from './thing';",
  "",
  "export function add(a: number, b: number): number {",
  "  return a + b;",
  "}",
  "",
  "// TODO: handle overflow",
  "export const double = (n: number) => n * 2;",
  "",
  "export function greet(name: string): string {",
  "  const trimmed = name.trim();",
  "  return `hello ${trimmed}`;",
  "}",
].join("\n");

/** Ten days old, a few commits, three stars, untouched create-next-app scaffolding. */
export function youngFixture(): RepoData {
  return {
    ...base(),
    createdAt: iso(10),
    pushedAt: iso(1),
    stars: 3,
    forks: 0,
    primaryLanguage: "TypeScript",
    languages: [{ name: "TypeScript", bytes: 9000 }, { name: "CSS", bytes: 1000 }],
    commits: Array.from({ length: 12 }, (_, i) => ({ date: iso(i * 0.8), author: "solo", message: `Add part ${i}`, additions: 40, deletions: 5 })),
    commitsLast30Days: 12,
    files: files([
      ["README.md", 1400], ["package.json", 600], ["package-lock.json", 90000], ["next.config.ts", 120],
      ["app/page.tsx", 2400], ["app/layout.tsx", 700], ["app/globals.css", 400], ["app/page.module.css", 3000],
      ["app/favicon.ico", 25000], ["public/next.svg", 1300], ["public/vercel.svg", 600], ["tsconfig.json", 600],
    ]),
    readme: "This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs).\n\n## Getting Started\n\n```bash\nnpm run dev\n```\n",
    manifest: {
      ecosystem: "npm",
      path: "package.json",
      dependencies: [
        { name: "next", declared: "16.0.0", dev: false },
        { name: "react", declared: "19.0.0", dev: false },
        { name: "typescript", declared: "^5", dev: true },
      ],
    },
    lockfile: { path: "package-lock.json", lastCommitAt: iso(10) },
    dependencyReleases: [release("react", "19.0.0", 19, 19, 300, 20), release("typescript", "^5", 5, 6, 400, 3)],
    framework: release("next", "16.0.0", 16, 16, 60, 2),
    sourceSamples: [{ path: "app/page.tsx", content: SAMPLE_TS }],
  };
}

/** A real-looking project with dependencies declared but no lockfile committed. */
export function noLockfileFixture(): RepoData {
  return {
    ...base(),
    createdAt: iso(900),
    pushedAt: iso(45),
    stars: 7,
    forks: 1,
    primaryLanguage: "Python",
    license: "MIT",
    languages: [{ name: "Python", bytes: 50000 }, { name: "Shell", bytes: 2000 }],
    commits: Array.from({ length: 40 }, (_, i) => ({ date: iso(45 + i * 9), author: i % 3 === 0 ? "bob" : "alice", message: `Fix issue ${i}`, additions: 12, deletions: 4 })),
    commitsLast30Days: 0,
    meanIssueCloseDays: 10,
    openIssueCount: 2,
    closedIssueCount: 1,
    staleOpenIssueCount: 1,
    files: files([
      ["README.md", 2200], ["LICENSE", 1000], ["requirements.txt", 80], ["widget/__init__.py", 200],
      ["widget/core.py", 9000], ["widget/cli_main.py", 4000], ["tests/test_core.py", 3000], [".flake8", 50],
    ]),
    readme: "# widget\n\nDoes one thing.\n\n```\npip install widget\n```\n",
    manifest: {
      ecosystem: "pypi",
      path: "requirements.txt",
      dependencies: [
        { name: "requests", declared: ">=2.20", dev: false },
        { name: "click", declared: "==7.0", dev: false },
      ],
    },
    lockfile: null,
    dependencyReleases: [release("requests", ">=2.20", 2, 2, 2900, 100), release("click", "==7.0", 7, 8, 2600, 200)],
    framework: null,
    sourceSamples: [{ path: "widget/core.py", content: "def run():\n    # FIXME: slow\n    return 1\n\ndef stop():\n    return 0\n" }],
  };
}

/** A mature, active, well-kept project. */
export function normalFixture(): RepoData {
  const sourceFiles: [string, number][] = [];
  for (let i = 0; i < 40; i++) sourceFiles.push([`src/lib/module-${i}.ts`, 3000 + i * 150]);
  for (let i = 0; i < 12; i++) sourceFiles.push([`src/components/Widget${i}.tsx`, 2500 + i * 100]);
  for (let i = 0; i < 18; i++) sourceFiles.push([`src/lib/module-${i}.test.ts`, 2000]);
  return {
    ...base(),
    createdAt: iso(1500),
    pushedAt: iso(0.5),
    stars: 12000,
    forks: 1400,
    primaryLanguage: "TypeScript",
    license: "MIT",
    diskUsageKb: 20000,
    hasDiscussions: true,
    discussionCount: 340,
    languages: [{ name: "TypeScript", bytes: 900000 }, { name: "JavaScript", bytes: 60000 }, { name: "CSS", bytes: 20000 }],
    commits: Array.from({ length: 30 }, (_, i) => ({ date: iso(i * 0.6), author: `dev${i % 30}`, message: `Improve module ${i}\n\nCloses #${100 + i}.`, additions: 30 + i, deletions: 10 })),
    commitsLast30Days: 50,
    meanIssueCloseDays: 3,
    openIssueCount: 120,
    closedIssueCount: 3000,
    staleOpenIssueCount: 15,
    meanPrMergeHours: 24,
    files: files([
      ...sourceFiles,
      ["README.md", 9000], ["LICENSE", 1000], ["CONTRIBUTING.md", 3000], ["SECURITY.md", 800],
      ["package.json", 1500], ["pnpm-lock.yaml", 300000], [".editorconfig", 200], [".prettierrc", 100],
      ["eslint.config.mjs", 900], [".github/dependabot.yml", 300], [".github/workflows/ci.yml", 1200],
      [".github/workflows/secrets.yml", 400], ["codecov.yml", 200], ["docs/index.md", 4000],
      ["docs/api/widgets.md", 6000], ["examples/basic/index.ts", 900], ["packages/core/index.ts", 1200],
      ["bench/run.ts", 800], ["CHANGELOG.md", 20000], ["CODE_OF_CONDUCT.md", 3000],
      [".github/ISSUE_TEMPLATE/bug.yml", 600], [".github/pull_request_template.md", 300],
    ]),
    releases: Array.from({ length: 12 }, (_, i) => ({ tag: `v4.${11 - i}.0`, publishedAt: iso(10 + i * 30), prerelease: false })),
    releaseCount: 140,
    tags: Array.from({ length: 30 }, (_, i) => `v4.${29 - i}.0`),
    tagCount: 150,
    mergedPrs: Array.from({ length: 30 }, (_, i) => ({ authorAssociation: i % 3 === 0 ? "CONTRIBUTOR" : "MEMBER", reviews: 1 + (i % 2) })),
    mergedPrCount: 2400,
    closedUnmergedPrCount: 600,
    openPrCount: 40,
    headOid: "a".repeat(40),
    readme: "# widget\n\n[![codecov](https://codecov.io/gh/acme/widget/badge.svg)](https://codecov.io/gh/acme/widget)\n\n" + "Widget docs. ".repeat(500) + "\n```ts\nimport { w } from 'widget'\n```\n```bash\npnpm add widget\n```\n```ts\nw()\n```\n",
    workflows: [
      { name: "ci.yml", content: "on: [push, pull_request]\njobs:\n  test:\n    strategy:\n      matrix:\n        node: [20, 22]\n    steps:\n      - run: pnpm lint\n      - run: pnpm build\n      - run: pnpm test --coverage\n      - uses: codecov/codecov-action@v4\n" },
      { name: "secrets.yml", content: "jobs:\n  scan:\n    steps:\n      - uses: gitleaks/gitleaks-action@v2\n" },
    ],
    manifest: {
      ecosystem: "npm",
      path: "package.json",
      dependencies: [
        { name: "react", declared: "^19.0.0", dev: false },
        { name: "zod", declared: "^3.23.0", dev: false },
        { name: "vitest", declared: "^4.0.0", dev: true },
      ],
    },
    lockfile: { path: "pnpm-lock.yaml", lastCommitAt: iso(4) },
    dependencyReleases: [release("zod", "^3.23.0", 3, 4, 250, 15), release("vitest", "^4.0.0", 4, 5, 200, 5)],
    framework: release("react", "^19.0.0", 19, 19, 300, 20),
    sourceSamples: [{ path: "src/lib/module-1.ts", content: SAMPLE_TS }],
  };
}

/**
 * A young solo repo with the traces coding assistants leave: tool trailers on most commits,
 * assistant config files, session notes at the root and uniform bulleted commit bodies.
 */
export function vibeCodedFixture(): RepoData {
  const n = normalFixture();
  const body = "\n\n- Add the handler\n- Wire up the route\n- Update tests\n\nCo-Authored-By: Claude <noreply@example.com>";
  return {
    ...n,
    fullName: "acme/quickapp",
    name: "quickapp",
    createdAt: iso(40),
    stars: 30,
    forks: 2,
    commits: Array.from({ length: 30 }, (_, i) => ({ date: iso(i * 0.3), author: "solo", message: `feat: add part ${i}${i % 4 === 0 ? "" : body}`, additions: 2200, deletions: 300 })),
    files: [...n.files, { path: "CLAUDE.md", size: 900 }, { path: ".cursorrules", size: 300 }, { path: "IMPLEMENTATION_SUMMARY.md", size: 4000 }, { path: "FIXES_COMPLETE.md", size: 2000 }, { path: "NEXT_STEPS.md", size: 800 }],
    mergedPrs: [],
    releases: [],
    releaseCount: 0,
    tags: [],
    tagCount: 0,
  };
}

export const FIXTURES: Record<string, () => RepoData> = {
  "zero data": zeroDataFixture,
  "under 30 days old": youngFixture,
  "no lockfile": noLockfileFixture,
  normal: normalFixture,
};

/** Builds a valid solid-color PNG data URI, to exercise the avatar path without the network. */
export function solidPngDataUri(size = 8, rgb: [number, number, number] = [124, 58, 237]): string {
  const row = Buffer.alloc(1 + size * 3);
  for (let x = 0; x < size; x++) row.set(rgb, 1 + x * 3);
  const raw = Buffer.concat(Array.from({ length: size }, () => row));
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(zlib.crc32(body) >>> 0);
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
  return `data:image/png;base64,${png.toString("base64")}`;
}

export function cardInputFrom(result: Omit<CardInput, "avatarDataUri">, avatar: string | null = null): CardInput {
  return { ...result, avatarDataUri: avatar };
}
