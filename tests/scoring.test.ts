import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearHttpCache } from "@/lib/cache";
import { cardHash } from "@/lib/card-hash";
import { Avatar, DEGRADED_MAX_CHARS, degradedLine, renderCardPng } from "@/lib/render";
import { safeFetchJson } from "@/lib/safe-fetch";
import {
  ALL_ARCHETYPES,
  ARCHETYPE_MAX_WORDS,
  DEFAULT_ARCHETYPES,
  EVEN_VERDICT,
  ORIGINALITY_SPLIT,
  PAIR_ARCHETYPES,
  VERDICT_MAX_CHARS,
  archetypeFor,
  pickArchetype,
  verdictForPair,
} from "@/lib/archetype";
import { MESSAGES, RateLimitError, rateLimitMessage } from "@/lib/errors";
import { checkRateLimit, fetchRepoData, parseRepoInput, resetDataCachesForTest, parseVersion, publishedAtForSpec, rangeKind, selectManifest, selectTopDependencies, setRateSnapshotForTest } from "@/lib/github";
import { GENRES, STANDARD_AVERAGED, genreScore, overallScore, scoreRepo, startOfUtcDay } from "@/lib/scoring";
import { PILLARS } from "@/lib/genres";
import { majorLag } from "@/lib/scoring/signals";
import { EVIDENCE_MAX, evidence } from "@/lib/scoring/evidence";
import { SECURITY_BASELINE, scoreSecurityPosture, securitySignals } from "@/lib/scoring/security-posture";
import { commitsInWindow, resolveVersionForSpec } from "@/lib/github";
import type { GenreId, GenreScore, RepoData } from "@/lib/types";
import { FIXTURES, NOW, iso, noLockfileFixture, normalFixture, youngFixture, zeroDataFixture } from "./fixtures";

const BANNED = [
  "elevate", "unleash", "seamless", "empower", "revolutionize", "game-changer", "supercharge",
  "effortless", "cutting-edge", "robust", "leverage", "harness", "delve", "dive into", "embark",
  "journey", "landscape", "realm", "tapestry", "testament", "unlock the power",
  "take it to the next level", "say goodbye to", "look no further", "in today's fast-paced",
  "amazing", "powerful", "beautiful",
];
const FORBIDDEN = /\b(AI|A\.I\.|LLM|GPT|Claude|Copilot|agent|prompt|vibe coding|machine learning|neural)\b/i;

function assertCopy(s: string) {
  expect(s).not.toContain("!");
  expect(s).not.toMatch(FORBIDDEN);
  for (const word of BANNED) expect(s.toLowerCase()).not.toContain(word);
  expect(s).toMatch(/^[\x20-\x7E]+$/);
}

function assertValidScore(score: number) {
  expect(Number.isNaN(score)).toBe(false);
  expect(Number.isInteger(score)).toBe(true);
  expect(score).toBeGreaterThanOrEqual(0);
  expect(score).toBeLessThanOrEqual(100);
}

describe("every genre on every fixture", () => {
  for (const [fixtureName, make] of Object.entries(FIXTURES)) {
    for (const genre of GENRES) {
      it(`${genre.id} stays within 0-100 for the ${fixtureName} fixture`, () => {
        assertValidScore(genre.score(make(), NOW));
      });
    }
  }

  it("covers exactly 20 standard genres in canonical order, chaos factor last", () => {
    expect(GENRES.map((g) => g.id)).toEqual([
      "heat", "pattern-originality", "security-posture", "doc-gospel", "test-signal", "community-pulse",
      "abandonment-risk", "code-aesthetics", "tooling-currency", "hype-cycle", "maintainability",
      "dependency-hygiene", "release-discipline", "ci-rigor", "issue-responsiveness", "contributor-diversity",
      "api-stability", "onboarding-clarity", "license-clarity", "chaos-factor",
    ]);
    expect(STANDARD_AVERAGED).toBe(19);
    for (const g of GENRES) expect(PILLARS.map((p) => p.id)).toContain(g.pillar);
  });
});

describe("edge cases", () => {
  const byId = (data: RepoData) => Object.fromEntries(scoreRepo(data, NOW).genres.map((g) => [g.id, g.score])) as Record<GenreId, number>;

  it("handles zero commits, zero issues, zero stars and an empty tree", () => {
    const s = byId(zeroDataFixture());
    expect(s.heat).toBe(0);
    expect(s["hype-cycle"]).toBe(0);
    expect(s["community-pulse"]).toBe(0);
    expect(s["pattern-originality"]).toBe(0);
    expect(s["abandonment-risk"]).toBe(0);
    expect(s["chaos-factor"]).toBe(0);
  });

  it("treats a brand-new empty repo as undecided rather than abandoned", () => {
    const fresh = { ...zeroDataFixture(), createdAt: iso(3) };
    expect(byId(fresh)["abandonment-risk"]).toBeGreaterThan(0);
  });

  it("scales commit counts for repos under 30 days old instead of penalizing them", () => {
    const young = youngFixture();
    const oldButSame = { ...young, createdAt: iso(1000) };
    expect(byId(young).heat).toBeGreaterThan(byId(oldButSame).heat);
  });

  it("penalizes a missing lockfile only when dependencies exist", () => {
    const withDeps = noLockfileFixture();
    const withLock = { ...withDeps, lockfile: { path: "poetry.lock", lastCommitAt: iso(20) } };
    expect(byId(withLock)["security-posture"]).toBeGreaterThan(byId(withDeps)["security-posture"]);
    const noDeps = { ...withDeps, manifest: null, dependencyReleases: [] };
    assertValidScore(byId(noDeps)["security-posture"]);
  });

  it("detects template scaffolding as less original", () => {
    const young = youngFixture();
    const cleaned = {
      ...young,
      readme: "# widget\n\nA thing that does widgets.",
      files: young.files.filter((f) => f.path.startsWith("public/") === false && f.path !== "app/page.module.css"),
    };
    expect(byId(cleaned)["pattern-originality"]).toBeGreaterThan(byId(young)["pattern-originality"]);
  });

  it("handles repos under 10 stars and with forks but zero stars", () => {
    const tiny = { ...normalFixture(), stars: 4, forks: 9 };
    assertValidScore(byId(tiny)["hype-cycle"]);
    const forkedOnly = { ...normalFixture(), stars: 0, forks: 3 };
    assertValidScore(byId(forkedOnly)["hype-cycle"]);
  });

  it("credits lint and formatter settings kept in pyproject.toml or run in CI", () => {
    const plain = { ...noLockfileFixture(), files: noLockfileFixture().files.filter((f) => f.path !== ".flake8") };
    const viaConfig = { ...plain, rootConfigs: [{ path: "pyproject.toml", content: "[tool.ruff]\nline-length = 100\n\n[tool.black]\n" }] };
    const viaCi = { ...plain, workflows: [{ name: "lint.yml", content: "steps:\n  - run: ruff check .\n  - run: black --check ." }] };
    expect(byId(viaConfig)["code-aesthetics"]).toBeGreaterThan(byId(plain)["code-aesthetics"]);
    expect(byId(viaCi)["code-aesthetics"]).toBeGreaterThan(byId(plain)["code-aesthetics"]);
  });

  it("caps archived repos on abandonment risk", () => {
    expect(byId({ ...normalFixture(), isArchived: true })["abandonment-risk"]).toBeLessThanOrEqual(10);
  });

  it("survives malformed timestamps and negative counts", () => {
    const broken: RepoData = {
      ...normalFixture(),
      createdAt: "not a date",
      pushedAt: "also not a date",
      stars: -5,
      forks: -1,
      commits: [{ date: "garbage", author: "x", message: "", additions: null, deletions: null }],
      meanIssueCloseDays: Number.NaN,
      meanPrMergeHours: -48,
      commitsLast30Days: -3,
      openIssueCount: 3,
      staleOpenIssueCount: 9,
    };
    for (const g of scoreRepo(broken, NOW).genres) assertValidScore(g.score);
  });

  it("stays within bounds across randomized fixtures", () => {
    let seed = 42;
    const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    const makers = Object.values(FIXTURES);
    for (let i = 0; i < 300; i++) {
      const d = makers[i % makers.length]();
      const mutated: RepoData = {
        ...d,
        stars: Math.floor(rand() * 100000),
        forks: Math.floor(rand() * 20000),
        createdAt: iso(rand() * 4000),
        pushedAt: rand() < 0.2 ? null : iso(rand() * 2000),
        openIssueCount: Math.floor(rand() * 500),
        staleOpenIssueCount: Math.floor(rand() * 120),
        closedIssueCount: Math.floor(rand() * 500),
        commits: d.commits.slice(0, Math.floor(rand() * d.commits.length)),
        files: d.files.filter(() => rand() < 0.8),
        readme: rand() < 0.3 ? null : d.readme,
        lockfile: rand() < 0.5 ? null : d.lockfile,
      };
      for (const g of scoreRepo(mutated, NOW).genres) assertValidScore(g.score);
    }
  });
});

describe("overall score and chaos factor", () => {
  it("is the mean of the 19 averaged genres and excludes chaos factor", () => {
    for (const make of Object.values(FIXTURES)) {
      const r = scoreRepo(make(), NOW);
      const core = r.genres.filter((g) => g.id !== "chaos-factor");
      expect(core).toHaveLength(19);
      expect(r.overall).toBe(Math.round(core.reduce((a, g) => a + g.score, 0) / 19));
      expect(r.chaos).toBe(r.genres[19].score);
      expect(r.depth).toBe("standard");
    }
  });

  it("does not move when only chaos factor changes", () => {
    const genres = scoreRepo(normalFixture(), NOW).genres;
    const calm = genres.map((g) => (g.id === "chaos-factor" ? { ...g, score: 0 } : g));
    const wild = genres.map((g) => (g.id === "chaos-factor" ? { ...g, score: 100 } : g));
    expect(overallScore(calm)).toBe(overallScore(wild));
  });

  it("raises chaos for contradictions and outlier files", () => {
    const d = normalFixture();
    const chaotic: RepoData = {
      ...d,
      files: [...d.files.filter((f) => f.path.includes("test") === false), { path: ".DS_Store", size: 6000 }, { path: "assets/demo.mp4", size: 9_000_000 }],
      languages: ["A", "B", "C", "D", "E", "F", "G"].map((name) => ({ name, bytes: 1000 })),
    };
    expect(scoreRepo(chaotic, NOW).chaos).toBeGreaterThan(scoreRepo(d, NOW).chaos);
  });

  it("is deterministic for the same data and reference time", () => {
    expect(scoreRepo(normalFixture(), NOW)).toEqual(scoreRepo(normalFixture(), NOW));
    expect(startOfUtcDay(NOW + 5 * 3600_000)).toBe(NOW);
  });
});

describe("archetype and verdict", () => {
  const core = GENRES.filter((g) => g.id !== "chaos-factor").map((g) => g.id) as Exclude<GenreId, "chaos-factor">[];
  const mapped = new Set([...Object.values(DEFAULT_ARCHETYPES), ...Object.values(PAIR_ARCHETYPES), ...Object.values(ORIGINALITY_SPLIT)]);

  it("keeps at least 8 archetypes and every one is reachable from the mapping", () => {
    expect(ALL_ARCHETYPES.length).toBeGreaterThanOrEqual(8);
    expect(new Set(ALL_ARCHETYPES)).toEqual(mapped);
  });

  it("keeps every label within 3 words, sentence case, and clean copy", () => {
    for (const label of ALL_ARCHETYPES) {
      expect(label.split(/\s+/).length).toBeLessThanOrEqual(ARCHETYPE_MAX_WORDS);
      expect(label.slice(1)).toBe(label.slice(1).toLowerCase());
      assertCopy(label);
    }
  });

  it("keeps every verdict for every high/low pair within 60 characters", () => {
    for (const high of core) {
      for (const low of core) {
        if (high === low) continue;
        const verdict = verdictForPair(high, low);
        expect(verdict.length).toBeLessThanOrEqual(VERDICT_MAX_CHARS);
        assertCopy(verdict);
        for (const second of core) assertCopy(archetypeFor(high, low, second));
      }
    }
    expect(EVEN_VERDICT.length).toBeLessThanOrEqual(VERDICT_MAX_CHARS);
    assertCopy(EVEN_VERDICT);
  });

  const withScores = (scores: Partial<Record<GenreId, number>>, base = 50): GenreScore[] =>
    GENRES.map((g) => genreScore(g.id, scores[g.id] ?? base, ""));

  it("picks from the highest and lowest genres, ignoring chaos factor", () => {
    expect(pickArchetype(withScores({ "hype-cycle": 95, "doc-gospel": 10, "chaos-factor": 100 }))).toEqual({
      archetype: "The hype machine",
      verdict: "Star growth leads, documentation lags.",
    });
  });

  it("splits originality-led repos by their second-highest genre", () => {
    expect(pickArchetype(withScores({ "pattern-originality": 100, "hype-cycle": 90, "security-posture": 5 })).archetype).toBe("The cult classic");
    expect(pickArchetype(withScores({ "pattern-originality": 100, "doc-gospel": 90, "security-posture": 5 })).archetype).toBe("The careful builder");
    expect(pickArchetype(withScores({ "pattern-originality": 100, "abandonment-risk": 90, "security-posture": 5 })).archetype).toBe("The odd inventor");
    expect(pickArchetype(withScores({ "pattern-originality": 100, "hype-cycle": 90, "test-signal": 5 })).archetype).toBe("The mad scientist");
  });

  it("gives a plain verdict when every genre has the same score", () => {
    expect(pickArchetype(withScores({}, 20)).verdict).toBe(EVEN_VERDICT);
  });
});

describe("user-visible strings", () => {
  it("keeps error messages and genre labels plain", () => {
    for (const m of Object.values(MESSAGES)) assertCopy(m);
    for (const g of GENRES) {
      assertCopy(g.label);
      assertCopy(g.short);
      // Sentence case: only the first letter and known acronyms are capitalized.
      const words = g.label.replace(/\b(CI|API)\b/g, (m) => m.toLowerCase());
      expect(words.slice(1)).toBe(words.slice(1).toLowerCase());
    }
    expect(MESSAGES.notFound).toBe("Repo not found.");
  });

  it("formats the rate limit message with minutes", () => {
    expect(rateLimitMessage(NOW + 12 * 60_000, NOW)).toBe("GitHub rate limit reached, try again in 12 minutes.");
    expect(rateLimitMessage(NOW + 30_000, NOW)).toBe("GitHub rate limit reached, try again in 1 minute.");
  });
});

describe("data layer helpers", () => {
  it("normalizes URLs and slugs", () => {
    const expected = { owner: "vercel", repo: "next.js" };
    for (const input of [
      "vercel/next.js",
      "https://github.com/vercel/next.js",
      "github.com/vercel/next.js/tree/canary/packages",
      "http://www.github.com/vercel/next.js.git",
      "git@github.com:vercel/next.js.git",
      "  https://github.com/vercel/next.js?tab=readme  ",
    ]) {
      expect(parseRepoInput(input)).toEqual(expected);
    }
    for (const bad of ["", "vercel", "https://github.com/", "bad owner/repo", "-x/y", "a/..", "x".repeat(400)]) {
      expect(() => parseRepoInput(bad)).toThrow();
    }
  });

  it("refuses calls when remaining quota is under 10 percent", async () => {
    const resetMs = Date.now() + 12 * 60_000;
    setRateSnapshotForTest("core", { limit: 5000, remaining: 499, resetMs, seenAt: Date.now() });
    await expect(checkRateLimit("core")).rejects.toBeInstanceOf(RateLimitError);
    setRateSnapshotForTest("core", { limit: 5000, remaining: 500, resetMs, seenAt: Date.now() });
    await expect(checkRateLimit("core")).resolves.toBeUndefined();
    setRateSnapshotForTest("core", undefined);
  });

  it("parses manifests from each supported ecosystem", () => {
    const npm = selectManifest({ packageJson: '{"dependencies":{"react":"^19.0.0"},"devDependencies":{"vitest":"4.0.0"}}' }, "TypeScript");
    expect(npm?.dependencies).toEqual([
      { name: "react", declared: "^19.0.0", dev: false },
      { name: "vitest", declared: "4.0.0", dev: true },
    ]);
    const py = selectManifest({ requirementsTxt: "Django==4.2.7\nrequests>=2.31 # http\n-e .\n" }, "Python");
    expect(py?.dependencies.map((d) => d.name)).toEqual(["django", "requests"]);
    const cargo = selectManifest({ cargoToml: '[package]\nname = "x"\n\n[dependencies]\nserde = "1.0"\ntokio = { version = "1.38", features = ["full"] }\n' }, "Rust");
    expect(cargo?.dependencies.map((d) => `${d.name}@${d.declared}`)).toEqual(["serde@1.0", "tokio@1.38"]);
    const go = selectManifest({ goMod: "module x\n\nrequire (\n\tgithub.com/spf13/cobra v1.8.0\n\tgolang.org/x/sys v0.20.0 // indirect\n)\n" }, "Go");
    expect(go?.dependencies.map((d) => d.name)).toEqual(["github.com/spf13/cobra"]);
    expect(selectManifest({}, null)).toBeNull();
  });

  it("parses versions and major lag, treating 0.x minors as majors", () => {
    expect(parseVersion("^18.2.0")).toEqual({ major: 18, minor: 2, base: "18.2.0" });
    expect(parseVersion("~=1.4")).toEqual({ major: 1, minor: 4, base: "1.4" });
    expect(parseVersion("latest")).toBeNull();
    expect(majorLag(1, 0, 4, 0)).toBe(3);
    expect(majorLag(0, 3, 0, 7)).toBe(4);
    expect(majorLag(null, null, 4, 0)).toBeNull();
  });

  it("dates a declared spec by the release it resolves to", () => {
    const summary = {
      latest: "8.1.0",
      lastPublishedAt: "2026-11-01T00:00:00Z",
      versions: [
        ["7.0.0", "2019-01-01T00:00:00Z"],
        ["7.10.5", "2020-07-01T00:00:00Z"],
        ["7.28.0", "2026-06-01T00:00:00Z"],
        ["8.0.0", "2026-08-01T00:00:00Z"],
        ["8.1.0", "2026-11-01T00:00:00Z"],
      ] as [string, string][],
    };
    expect(rangeKind("^7.10.5", "npm")).toBe("major");
    expect(rangeKind("~7.10.5", "npm")).toBe("minor");
    expect(rangeKind("7.10.5", "npm")).toBe("exact");
    expect(rangeKind("7.10", "cargo")).toBe("major");
    expect(rangeKind(">=7", "pypi")).toBe("any");
    expect(publishedAtForSpec(summary, "^7.10.5", "npm")).toBe("2026-06-01T00:00:00Z");
    expect(publishedAtForSpec(summary, "~7.10.5", "npm")).toBe("2020-07-01T00:00:00Z");
    expect(publishedAtForSpec(summary, "7.10.5", "npm")).toBe("2020-07-01T00:00:00Z");
    expect(publishedAtForSpec(summary, ">=7", "pypi")).toBe("2026-11-01T00:00:00Z");
    expect(publishedAtForSpec(summary, "latest", "npm")).toBe("2026-11-01T00:00:00Z");
  });

  it("samples top dependencies evenly and skips the framework and local specs", () => {
    const deps = Array.from({ length: 30 }, (_, i) => ({ name: `@babel/p${String(i).padStart(2, "0")}`, declared: "^7.0.0", dev: true }));
    const manifest = {
      ecosystem: "npm" as const,
      path: "package.json",
      dependencies: [...deps, { name: "react", declared: "^19.0.0", dev: false }, { name: "local", declared: "workspace:*", dev: false }, { name: "zod", declared: "^4.0.0", dev: false }],
    };
    const picked = selectTopDependencies(manifest, "react");
    expect(picked).toHaveLength(12);
    expect(picked[0].name).toBe("zod");
    expect(picked.map((d) => d.name)).not.toContain("react");
    expect(picked.map((d) => d.name)).not.toContain("local");
    expect(picked[picked.length - 1].name > "@babel/p20").toBe(true);
  });
});


describe("degraded mode: outside hosts fail, the card still renders", () => {
  const HOSTS = [
    { host: "deps.dev", plan: "depsDev", genre: "tooling-currency", reason: (m: string) => `deps.dev ${m}` },
    { host: "raw.githubusercontent.com", plan: "raw", genre: "maintainability", reason: (m: string) => `raw.githubusercontent ${m}` },
    { host: "avatar host", plan: "avatar", genre: null, reason: (m: string) => `avatar ${m}` },
  ] as const;
  const MODES = ["500", "timeout", "404"] as const;
  let seq = 0;

  beforeEach(() => {
    process.env.GITHUB_TOKEN = "test-token";
    resetDataCachesForTest();
    clearHttpCache();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  for (const h of HOSTS) {
    for (const mode of MODES) {
      it(`${h.host} answering ${mode}`, async () => {
        const { installFetchMock } = await import("./github-mock");
        const plan = { depsDev: "ok", raw: "ok", avatar: "ok", [h.plan]: mode } as const;
        const { calls } = installFetchMock(plan);
        const data = await fetchRepoData("mockorg", `widget-${h.plan}-${mode}-${seq++}`, NOW);
        const result = scoreRepo(data, NOW);

        expect(Number.isFinite(result.overall)).toBe(true);
        expect(result.degraded).toContain(h.reason(mode));
        if (h.genre) {
          expect(result.genres.find((g) => g.id === h.genre)?.score).toBe(50);
          expect(result.notScored).toEqual([h.genre]);
        } else {
          expect(data.avatarDataUri).toBeNull();
          expect(result.notScored).toEqual([]);
        }
        for (const g of result.genres) assertValidScore(g.score);
        // Heat, abandonment risk and hype cycle never depend on these hosts.
        const healthy = scoreRepo({ ...data, degraded: [], notScored: [] }, NOW);
        for (const id of ["heat", "abandonment-risk", "hype-cycle"] as const) {
          expect(result.genres.find((g) => g.id === id)?.score).toBe(healthy.genres.find((g) => g.id === id)?.score);
        }

        // One retry on 5xx and timeout, none on 404.
        const hostCalls = calls.filter((c) =>
          h.plan === "depsDev" ? c.includes("api.deps.dev") : h.plan === "raw" ? c.includes("raw.githubusercontent.com") : c.includes("avatars."),
        );
        const unique = new Set(hostCalls).size;
        expect(hostCalls.length).toBe(mode === "404" ? unique : unique * 2);

        const png = await renderCardPng({ ...result, avatarDataUri: data.avatarDataUri });
        expect(png.subarray(1, 4).toString("ascii")).toBe("PNG");
        expect(png.readUInt32BE(16)).toBe(1200);
        expect(png.readUInt32BE(20)).toBe(1200);
      });
    }
  }

  it("scores everything when every host answers", async () => {
    const { installFetchMock } = await import("./github-mock");
    installFetchMock({ depsDev: "ok", raw: "ok", avatar: "ok" });
    const data = await fetchRepoData("mockorg", "widget-healthy", NOW);
    const result = scoreRepo(data, NOW);
    expect(result.degraded).toEqual([]);
    expect(result.notScored).toEqual([]);
    expect(data.avatarDataUri).toMatch(/^data:image\/png;base64,/);
    expect(data.dependencyReleases.length).toBeGreaterThan(0);
  });

  it("renders the fallback avatar as an initial in an 80px circle", async () => {
    const el = Avatar({ src: null, initial: "M" }) as unknown as { type: string; props: { style: Record<string, unknown>; children: unknown } };
    expect(el.type).toBe("div");
    expect(el.props.style).toMatchObject({ display: "flex", width: 80, height: 80, borderRadius: 40, justifyContent: "center" });
    expect(el.props.children).toBe("M");
    const card = { ...scoreRepo(normalFixture(), NOW), avatarDataUri: null };
    const png = await renderCardPng(card);
    expect(png.readUInt32BE(16)).toBe(1200);
  });

  it("writes the not-scored line with a capitalised label and lowercase genres", () => {
    expect(degradedLine([])).toBeNull();
    const two = degradedLine(["tooling-currency", "pattern-originality"]);
    expect(two).toBe("Not scored: tooling currency, pattern originality");
    // 12 + 16 + 2 + 19 characters.
    expect(two?.length).toBe(49);
    expect(two?.length).toBeLessThanOrEqual(DEGRADED_MAX_CHARS);
    expect(two).toMatch(/^Not scored: [a-z ,]+$/);
  });

  it("cuts a long not-scored list at the last comma that fits, never inside a word", () => {
    const three = degradedLine(["tooling-currency", "pattern-originality", "maintainability"]);
    expect("Not scored: tooling currency, pattern originality, maintainability".length).toBeGreaterThan(DEGRADED_MAX_CHARS);
    expect(three).toBe("Not scored: tooling currency, pattern originality");
    const four = degradedLine(["tooling-currency", "pattern-originality", "maintainability", "security-posture"]) ?? "";
    expect(four).toBe("Not scored: tooling currency, pattern originality");
    for (const line of [three ?? "", four]) {
      expect(line.length).toBeLessThanOrEqual(DEGRADED_MAX_CHARS);
      expect(line.endsWith(",")).toBe(false);
      // Every listed name is a whole genre label.
      const names = line.replace("Not scored: ", "").split(", ");
      for (const n of names) expect(GENRES.map((g) => g.label.toLowerCase())).toContain(n);
    }
  });

  it("says all genres when every averaged genre is not scored", () => {
    expect(degradedLine(GENRES.map((g) => g.id))).toBe("Not scored: all genres");
  });
});

describe("safe fetch", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("times out with AbortSignal, retries once, and never throws", async () => {
    let attempts = 0;
    vi.stubGlobal("fetch", (_url: string, init: RequestInit) => {
      attempts++;
      return new Promise((_resolve, reject) => {
        init.signal?.addEventListener("abort", () => reject(init.signal?.reason));
      });
    });
    const res = await safeFetchJson("https://api.deps.dev/v3/systems/npm/packages/x", { timeoutMs: 40 });
    expect(res).toEqual({ ok: false, reason: "deps.dev timeout" });
    expect(attempts).toBe(2);
  });

  it("does not retry a 4xx and reports bad json plainly", async () => {
    let attempts = 0;
    vi.stubGlobal("fetch", async () => {
      attempts++;
      return new Response("nope", { status: 404 });
    });
    expect(await safeFetchJson("https://avatars.githubusercontent.com/u/1")).toEqual({ ok: false, reason: "avatar 404" });
    expect(attempts).toBe(1);
    vi.stubGlobal("fetch", async () => new Response("not json", { status: 200 }));
    expect(await safeFetchJson("https://api.deps.dev/x")).toEqual({ ok: false, reason: "deps.dev bad json" });
  });
});

describe("card hash for permalinks", () => {
  it("is stable for the same fixture and changes when one genre score changes", () => {
    const a = scoreRepo(normalFixture(), NOW);
    const b = scoreRepo(normalFixture(), NOW);
    expect(cardHash(a)).toBe(cardHash(b));
    expect(cardHash(a)).toMatch(/^[0-9a-f]{12}$/);
    const changed = { ...a, genres: a.genres.map((g) => (g.id === "heat" ? { ...g, score: g.score === 100 ? 99 : g.score + 1 } : g)) };
    expect(cardHash(changed)).not.toBe(cardHash(a));
  });
});


describe("security posture", () => {
  const strong = () => normalFixture();
  const sec = (d: RepoData) => scoreSecurityPosture(d, NOW);
  const withoutPolicy = (d: RepoData): RepoData => ({ ...d, securityPolicyEnabled: false, files: d.files.filter((f) => /SECURITY/i.test(f.path) === false) });
  const withAdvisories = (d: RepoData, n: number): RepoData => ({
    ...d,
    dependencyReleases: d.dependencyReleases.map((r, i) => ({ ...r, advisories: i < n ? 2 : 0 })),
    framework: d.framework ? { ...d.framework, advisories: n > d.dependencyReleases.length ? 1 : 0 } : null,
  });

  it("scores a repo with strong hygiene near the top", () => {
    const r = sec(strong());
    expect(r.score).toBeGreaterThanOrEqual(85);
    // The full line would pass 69 characters, so it stops after the last whole part that fits.
    expect(r.evidence).toBe("Security policy, update bot, code scanning, lockfile");
  });

  it("drops when the security policy is missing", () => {
    const r = sec(withoutPolicy(strong()));
    expect(r.score).toBe(50 - 5 + 12 + 10 + 8 + 5 + 5);
    expect(r.score).toBeLessThan(sec(strong()).score);
    expect(r.evidence.startsWith("No security policy")).toBe(true);
  });

  it("counts an organization-level policy reported by GitHub", () => {
    const orgPolicy = { ...withoutPolicy(strong()), securityPolicyEnabled: true };
    expect(sec(orgPolicy).score).toBe(sec(strong()).score);
  });

  it("drops for dependencies with known advisories and says so first", () => {
    const clean = sec(withoutPolicy(strong()));
    const two = sec(withAdvisories(withoutPolicy(strong()), 2));
    expect(two.score).toBe(clean.score - 5 - 20);
    expect(two.evidence.startsWith("2 dependencies with known advisories")).toBe(true);
    // The advisory penalty is capped at 30.
    const many: RepoData = {
      ...withoutPolicy(strong()),
      dependencyReleases: Array.from({ length: 6 }, (_, i) => ({ ...strong().dependencyReleases[0], name: `dep${i}`, advisories: 1 })),
    };
    expect(sec(many).score).toBe(clean.score - 5 - 30);
  });

  it("starts at a neutral 50, so a repo with no signals is not zero", () => {
    expect(SECURITY_BASELINE).toBe(50);
    const docsOnly: RepoData = { ...zeroDataFixture(), files: [{ path: "README.md", size: 4000 }], readme: "# list" };
    const r = sec(docsOnly);
    expect(r.score).toBe(45);
    expect(r.evidence).toBe("No security policy");
    expect(byIdScore(docsOnly, "security-posture")).toBe(45);
  });

  it("penalizes declared dependencies without a lockfile", () => {
    const d = noLockfileFixture();
    const s = securitySignals(d, NOW);
    expect(s.hasDependencies).toBe(true);
    expect(s.lockfile).toBe(false);
    expect(sec(d).evidence).toContain("no lockfile");
    expect(sec({ ...d, lockfile: { path: "poetry.lock", lastCommitAt: iso(20) } }).score).toBe(sec(d).score + 18 + 5);
  });

  it("recognizes workflow security scanners such as CodeQL and zizmor", () => {
    const bare: RepoData = { ...zeroDataFixture(), workflows: [] };
    for (const content of ["uses: github/codeql-action/analyze@v3", "run: uvx zizmor .", "uses: ossf/scorecard-action@v2"]) {
      const d = { ...bare, workflows: [{ name: "ci.yml", content }] };
      expect(securitySignals(d, NOW).scanning).toBe(true);
    }
    expect(securitySignals({ ...bare, workflows: [{ name: "ci.yml", content: "run: npm test" }] }, NOW).scanning).toBe(false);
  });

  it("skips the advisory signal when deps.dev did not answer", () => {
    const unknown: RepoData = {
      ...strong(),
      dependencyReleases: strong().dependencyReleases.map((r) => ({ ...r, advisories: null })),
      framework: strong().framework ? { ...strong().framework!, advisories: null } : null,
    };
    expect(securitySignals(unknown, NOW).advisoryChecked).toBe(0);
    expect(sec(unknown).evidence).not.toContain("advisories");
  });

  it("reads advisories from deps.dev at the resolved version", async () => {
    process.env.GITHUB_TOKEN = "test-token";
    resetDataCachesForTest();
    clearHttpCache();
    const { installFetchMock } = await import("./github-mock");
    const { calls } = installFetchMock({ depsDev: "ok", raw: "ok", avatar: "ok" });
    const data = await fetchRepoData("mockorg", "widget-advisories", NOW);
    const zod = data.dependencyReleases.find((r) => r.name === "zod");
    expect(zod?.resolvedVersion).toBe("3.23.0");
    expect(zod?.advisories).toBe(1);
    expect(calls.some((c) => c.endsWith("/packages/zod/versions/3.23.0"))).toBe(true);
    const r = scoreRepo(data, NOW).genres.find((g) => g.id === "security-posture");
    expect(r?.evidence.startsWith("1 dependency with known advisories")).toBe(true);
    vi.unstubAllGlobals();
  });
});

function byIdScore(data: RepoData, id: GenreId): number {
  return scoreRepo(data, NOW).genres.find((g) => g.id === id)?.score ?? -1;
}

describe("evidence lines", () => {
  it("gives every genre a short, sentence case, plain evidence line on every fixture", () => {
    for (const make of Object.values(FIXTURES)) {
      for (const g of scoreRepo(make(), NOW).genres) {
        expect(g.evidence.length).toBeGreaterThan(0);
        expect(g.evidence.length).toBeLessThanOrEqual(EVIDENCE_MAX);
        expect(g.evidence.length).toBeLessThan(70);
        expect(g.evidence.charAt(0)).toBe(g.evidence.charAt(0).toUpperCase());
        assertCopy(g.evidence);
      }
    }
  });

  it("describes the normal fixture factually", () => {
    const ev = Object.fromEntries(scoreRepo(normalFixture(), NOW).genres.map((g) => [g.id, g.evidence]));
    expect(ev.heat).toBe("Last push today, 50 commits in 30 days, PRs merge in 24 hours");
    expect(ev["hype-cycle"]).toMatch(/^12k stars, /);
    expect(ev["test-signal"]).toMatch(/^18 test files for \d+ source files, CI, coverage config$/);
  });

  it("keeps whole parts when cutting a long line", () => {
    const line = evidence(["first part here", "a much longer second part that keeps going", "third part that cannot fit at all"]);
    expect(line).toBe("First part here, a much longer second part that keeps going");
    expect(evidence([null, false, ""])).toBe("No signals to measure");
    const long = evidence(["word ".repeat(30)]);
    expect(long.length).toBeLessThanOrEqual(EVIDENCE_MAX);
    expect(long.endsWith(" ")).toBe(false);
  });

  it("marks not-scored and unavailable genres plainly", () => {
    const r = scoreRepo({ ...normalFixture(), notScored: ["tooling-currency"] }, NOW);
    expect(r.genres.find((g) => g.id === "tooling-currency")?.evidence).toBe("Not scored: its source data could not be fetched");
  });
});

describe("version resolution for advisory lookups", () => {
  const summary = {
    latest: "4.1.0",
    lastPublishedAt: iso(5),
    versions: [["3.22.0", iso(400)], ["3.23.8", iso(200)], ["4.0.0", iso(100)], ["4.1.0", iso(5)]] as [string, string][],
  };

  it("picks a version deps.dev actually lists", () => {
    expect(resolveVersionForSpec(summary, "^3.22.0", "npm")).toBe("3.23.8");
    expect(resolveVersionForSpec(summary, "3.22.0", "npm")).toBe("3.22.0");
    expect(resolveVersionForSpec(summary, "*", "npm")).toBe("4.1.0");
    expect(resolveVersionForSpec(summary, ">=3", "npm")).toBe("4.1.0");
    expect(resolveVersionForSpec(summary, "^9.0.0", "npm")).toBe("4.1.0");
    const go = { latest: "v1.9.0", lastPublishedAt: iso(1), versions: [["v1.8.2", iso(50)], ["v1.9.0", iso(1)]] as [string, string][] };
    expect(resolveVersionForSpec(go, "v1.8.2", "go")).toBe("v1.8.2");
  });
});

describe("commit window", () => {
  it("counts exactly when the sample reaches past 30 days, and extrapolates when it does not", () => {
    expect(commitsInWindow(Array.from({ length: 30 }, (_, i) => iso(i * 3)), NOW)).toBe(11);
    // 30 commits spanning 5.8 days: 30 * 30 / 5.8.
    expect(commitsInWindow(Array.from({ length: 30 }, (_, i) => iso(i * 0.2)), NOW)).toBe(155);
    expect(commitsInWindow([], NOW)).toBe(0);
    expect(commitsInWindow(["garbage", iso(2)], NOW)).toBe(1);
  });
});
