import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { jsonLdText } from "@/components/JsonLd";
import { buildDashboard, topWithOther } from "@/lib/dashboard";
import { scoreRepo } from "@/lib/scoring";
import { breadcrumbLd, repoAnalysisLd } from "@/lib/seo";
import type { CardInput, RepoData } from "@/lib/types";
import { NOW, normalFixture, vibeCodedFixture } from "./fixtures";

describe("buildDashboard", () => {
  it("derives stats, activity, authors, releases, layout and health from RepoData", () => {
    const data = normalFixture();
    const d = buildDashboard(data, NOW);
    expect(d.repo).toBe(data.fullName);
    expect(d.stats.stars).toBe(data.stars);
    expect(d.stats.releases).toBe(data.releaseCount);
    expect(d.activity.reduce((a, b) => a + b.commits, 0)).toBe(data.commits.length);
    for (let i = 1; i < d.activity.length; i++) expect(d.activity[i - 1].day < d.activity[i].day).toBe(true);
    expect(d.authors.length).toBeGreaterThan(0);
    expect(d.authors.length).toBeLessThanOrEqual(7);
    expect(d.releases.length).toBe(data.releases.length);
    expect(d.directories.length).toBeLessThanOrEqual(9);
    expect(d.health.find((h) => h.label === "README")?.present).toBe(true);
    expect(d.health.find((h) => h.label === "Contributing guide")?.present).toBe(true);
    expect(d.partial).toBe(false);
  });

  it("is deterministic and marks REST data as partial", () => {
    expect(buildDashboard(normalFixture(), NOW)).toEqual(buildDashboard(normalFixture(), NOW));
    expect(buildDashboard({ ...normalFixture(), source: "rest" }, NOW).partial).toBe(true);
  });

  it("leaves bots out of authors and bumps out of commit sizes", () => {
    const n = normalFixture();
    const data: RepoData = {
      ...n,
      commits: [
        { date: new Date(NOW).toISOString(), author: "dependabot[bot]", message: "Bump x from 1 to 2", additions: 5, deletions: 5 },
        { date: new Date(NOW).toISOString(), author: "dev", message: "Fix parser", additions: 10, deletions: 2 },
      ],
    };
    const d = buildDashboard(data, NOW);
    expect(d.authors.map((a) => a.name)).toEqual(["dev"]);
    expect(d.commitBars.map((b) => b.subject)).toEqual(["Fix parser"]);
  });

  it("folds the tail into Other", () => {
    const items = Array.from({ length: 10 }, (_, i) => ({ name: `n${i}`, value: 10 - i }));
    const t = topWithOther(items, 3);
    expect(t.map((x) => x.name)).toEqual(["n0", "n1", "n2", "Other"]);
    expect(t[3].value).toBe(items.slice(3).reduce((a, b) => a + b.value, 0));
    expect(topWithOther(items.slice(0, 4), 3)).toHaveLength(4);
  });
});

describe("structured data", () => {
  it("escapes characters that could end the script element", () => {
    const text = jsonLdText({ name: "</script><script>alert(1)</script>", sep: "a b" });
    expect(text).not.toContain("<");
    expect(text).not.toContain(" ");
    expect(JSON.parse(text)).toEqual({ name: "</script><script>alert(1)</script>", sep: "a b" });
  });

  it("describes a repo page and breadcrumbs with absolute URLs, no ratings markup", () => {
    vi.stubEnv("SITE_URL", "https://vibecard.example");
    const r = scoreRepo(normalFixture(), NOW);
    const ld = repoAnalysisLd(r, "https://vibecard.example/card/acme/widget") as Record<string, unknown>;
    expect(ld["@type"]).toBe("WebPage");
    expect(JSON.stringify(ld)).toContain(`https://github.com/${r.fullName}`);
    expect(JSON.stringify(ld)).not.toMatch(/Rating|Review/);
    const bc = breadcrumbLd([["VibeCard", "/"], ["Explore", "/explore"]]) as { itemListElement: { item: string }[] };
    expect(bc.itemListElement[1].item).toBe("https://vibecard.example/explore");
    vi.unstubAllEnvs();
  });
});

const loadRepoAnalysis = vi.fn(async (input: string) => {
  const [owner, name] = input.split("/");
  const data = { ...vibeCodedFixture(), owner, name, fullName: `${owner}/${name}` };
  const card: CardInput = { ...scoreRepo(data, NOW), avatarDataUri: null };
  return { card, data };
});
vi.mock("@/lib/card-data", async (orig) => ({
  ...(await orig<typeof import("@/lib/card-data")>()),
  loadRepoAnalysis: (input: string) => loadRepoAnalysis(input),
}));
vi.mock("next/link", () => ({
  default: ({ href, children, prefetch: _p, ...rest }: { href: string; children: unknown; prefetch?: boolean }) => createElement("a", { href, ...rest }, children as never),
}));

afterEach(() => vi.unstubAllGlobals());

describe("/card/[owner]/[repo]/analysis", () => {
  it("renders every section from the server without any fetch", async () => {
    const fetchSpy = vi.fn(async () => new Response("unexpected", { status: 500 }));
    vi.stubGlobal("fetch", fetchSpy);
    const mod = await import("@/app/card/[owner]/[repo]/analysis/page");
    const html = renderToString(await mod.default({ params: Promise.resolve({ owner: "acme", repo: "quickapp" }) }));
    const text = html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");
    for (const t of ["acme/quickapp repository analysis", "Pillars", "Origin estimate: Vibe-coded", "All 20 genres", "Commit activity", "Commit size", "Who wrote the recent commits", "Languages", "Releases", "Where the files are", "File types", "Dependencies", "Repository health files", "How to raise this score", "Table view"]) {
      expect(text).toContain(t);
    }
    expect(html).toContain('type="application/ld+json"');
    expect(html).toContain('href="/card/acme/quickapp"');
    expect(text).not.toMatch(/[!–—]/);
    expect(text).not.toMatch(/(\bA\.I\.|\b(LLM|GPT|Claude|Copilot|agent|vibe coding|machine learning|neural)\b)/i);
    expect(fetchSpy).not.toHaveBeenCalled();
    const meta = await mod.generateMetadata({ params: Promise.resolve({ owner: "acme", repo: "quickapp" }) });
    expect(meta.title).toBe("acme/quickapp repository analysis - VibeCard");
    expect(String(meta.description)).toContain("20 genres");
  });
});
