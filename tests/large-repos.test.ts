import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { clearHttpCache } from "@/lib/cache";
import { fetchRepoDataWithFallback, resetDataCachesForTest } from "@/lib/github";
import { readCardMeta, pngSize } from "@/lib/png-meta";
import { type CardFonts, degradedLine, loadCardFonts, renderCardPng } from "@/lib/render";
import { NOT_SCORED, scoreRepo } from "@/lib/scoring";
import { NOW } from "./fixtures";
import { type GraphqlMode, type RestMode, installFetchMock } from "./github-mock";

/**
 * Large repos: GitHub's GraphQL endpoint answering 502 (as it did for the kernel after
 * about 11 seconds), timing out, or both GraphQL and REST failing. The card must still
 * render, with a finite overall and a not-scored line that matches what was not scored.
 */

const REPOS = ["torvalds/linux", "microsoft/vscode"] as const;

const SCENARIOS: { name: string; graphql: GraphqlMode; rest: RestMode; reason: string }[] = [
  { name: "GraphQL 502, REST answers", graphql: "502", rest: "ok", reason: "GitHub GraphQL 502" },
  { name: "GraphQL timeout, REST answers", graphql: "timeout", rest: "ok", reason: "GitHub GraphQL timeout" },
  { name: "GraphQL and REST both fail", graphql: "502", rest: "502", reason: "GitHub GraphQL 502" },
];

let fonts: CardFonts;

beforeAll(async () => {
  fonts = await loadCardFonts();
});

beforeEach(() => {
  process.env.GITHUB_TOKEN = "test-token";
  resetDataCachesForTest();
  clearHttpCache();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function expectValidCard(card: Parameters<typeof renderCardPng>[0]) {
  const png = await renderCardPng(card, fonts);
  expect(png.subarray(1, 4).toString("ascii")).toBe("PNG");
  expect(pngSize(png)).toEqual({ width: 1200, height: 1200 });
  expect(readCardMeta(png)?.repo).toBe(card.fullName);
  return png;
}

for (const slug of REPOS) {
  describe(slug, () => {
    for (const sc of SCENARIOS) {
      it(sc.name, async () => {
        const { calls } = installFetchMock({ depsDev: "ok", raw: "ok", avatar: "ok", graphql: sc.graphql, rest: sc.rest });
        const data = await fetchRepoDataWithFallback(slug, NOW);
        const result = scoreRepo(data, NOW);
        const card = { ...result, avatarDataUri: data.avatarDataUri };

        await expectValidCard(card);
        expect(Number.isFinite(result.overall)).toBe(true);
        expect(result.degraded).toContain(sc.reason);
        // The 6 second GraphQL call is never retried; a retry would double the wait.
        expect(calls.filter((c) => c.endsWith("/graphql"))).toHaveLength(1);

        if (sc.rest === "ok") {
          expect(data.source).toBe("rest");
          expect(data.unavailable).toBe(false);
          expect(data.fullName).toBe(slug);
          // REST cannot measure these; the genres reading them reweight instead of failing.
          expect(data.meanIssueCloseDays).toBeNull();
          expect(data.meanPrMergeHours).toBeNull();
          expect(data.discussionCount).toBeNull();
          expect(data.commits).toHaveLength(30);
          expect(data.openIssueCount).toBe(3);
          expect(data.closedIssueCount).toBe(10);
          expect(data.staleOpenIssueCount).toBe(1);
          expect(data.files.length).toBeGreaterThan(0);
          expect(data.readme).toContain("mocked");
          expect(data.manifest?.ecosystem).toBe("npm");
          expect(data.lockfile?.lastCommitAt).not.toBeNull();
          // Nothing was left unmeasured, so the card carries no not-scored line.
          expect(result.notScored).toEqual([]);
          expect(degradedLine(result.notScored)).toBeNull();
          for (const id of ["heat", "community-pulse"] as const) {
            const score = result.genres.find((g) => g.id === id)?.score;
            expect(Number.isFinite(score)).toBe(true);
          }
          expect(result.archetype).not.toBe("No data");
        } else {
          expect(data.unavailable).toBe(true);
          expect(data.source).toBe("none");
          expect(result.unavailable).toBe(true);
          expect(result.genres.every((g) => g.score === NOT_SCORED)).toBe(true);
          expect(result.overall).toBe(NOT_SCORED);
          expect(result.notScored).toHaveLength(20);
          expect(degradedLine(result.notScored)).toBe("Not scored: all genres");
          expect(result.verdict).toBe("GitHub request failed.");
          expect(result.degraded).toContain("GitHub REST 502");
        }
      });
    }
  });
}

describe("GraphQL node limit", () => {
  it("falls back to REST when GitHub reports the node limit", async () => {
    installFetchMock({ depsDev: "ok", raw: "ok", avatar: "ok", graphql: "nodelimit", rest: "ok" });
    const data = await fetchRepoDataWithFallback("torvalds/linux", NOW);
    expect(data.source).toBe("rest");
    expect(data.degraded).toContain("GitHub GraphQL node limit exceeded");
    await expectValidCard({ ...scoreRepo(data, NOW), avatarDataUri: data.avatarDataUri });
  });

  it("still scores the card when the rate limit check times out", async () => {
    installFetchMock({ depsDev: "ok", raw: "ok", avatar: "ok", rateLimit: "timeout" });
    const data = await fetchRepoDataWithFallback("torvalds/linux", NOW);
    expect(data.unavailable).toBe(false);
    expect(data.source).toBe("graphql");
    expect(scoreRepo(data, NOW).notScored).toEqual([]);
  });

  it("uses the GraphQL path when it answers", async () => {
    const { calls } = installFetchMock({ depsDev: "ok", raw: "ok", avatar: "ok" });
    const data = await fetchRepoDataWithFallback("torvalds/linux", NOW);
    expect(data.source).toBe("graphql");
    expect(data.meanIssueCloseDays).toBe(5);
    expect(data.meanPrMergeHours).toBe(24);
    // Mock commits are every 3 days, days 0 to 30 inclusive: 11 in the window.
    expect(data.commitsLast30Days).toBe(11);
    // No REST metadata or search calls on the GraphQL path.
    expect(calls.some((c) => c.includes("/search/issues"))).toBe(false);
  });
});
