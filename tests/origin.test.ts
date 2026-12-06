import { describe, expect, it } from "vitest";
import { isCleanCopy } from "@/lib/copy-rules";
import { VIBE_THRESHOLD, authoredCommits, classifyOrigin, originBreakdown, originPoints, originSignals, originStrength } from "@/lib/scoring/origin";
import type { CommitInfo, RepoData } from "@/lib/types";
import { NOW, normalFixture, vibeCodedFixture } from "./fixtures";

const DAY = 86_400_000;
const iso = (daysAgo: number) => new Date(NOW - daysAgo * DAY).toISOString();
const commit = (message: string, author = "dev", daysAgo = 1, additions: number | null = 40, deletions: number | null = 20): CommitInfo => ({
  date: iso(daysAgo),
  author,
  message,
  additions,
  deletions,
});

/** A young solo repo with no workflow tells, to test one signal at a time. */
function plain(over: Partial<RepoData> = {}): RepoData {
  const n = normalFixture();
  return {
    ...n,
    createdAt: iso(300),
    commits: Array.from({ length: 20 }, (_, i) => commit(`Add module ${i}`, "solo", i)),
    mergedPrs: [],
    readme: "# Tool\n\nA small tool.\n\n## Install\n\nnpm install tool\n",
    sourceSamples: [{ path: "src/a.ts", content: "export const a = 1;\n" }],
    ...over,
  };
}

const PIC = String.fromCodePoint(0x1f680); // a pictograph, built at runtime so no file holds one
const DASH = "\u2014";

describe("origin signals", () => {
  it("leaves bots, merges, reverts and dependency bumps out of commit measures", () => {
    const bulleted = "Bump lib\n\n- a\n- b\n- c";
    const commits = [
      commit(bulleted, "dependabot[bot]"),
      commit("Merge pull request #1 from x/y\n\n- a\n- b\n- c"),
      commit('Revert "Add thing"'),
      commit("chore(deps): bump x from 1 to 2\n\n- a\n- b\n- c"),
      commit("Fix parser"),
    ];
    expect(authoredCommits(commits).map((c) => c.message)).toEqual(["Fix parser"]);
    const s = originSignals(plain({ commits }), NOW);
    expect(s.bulletBodyShare).toBe(0);
  });

  it("counts informal subjects as a sign of people, only with enough commits", () => {
    const informal = Array.from({ length: 12 }, (_, i) => commit(i % 2 === 0 ? "wip" : "fix typo", "solo", i));
    const s = originSignals(plain({ commits: informal }), NOW);
    expect(s.informalShare).toBe(1);
    expect(originBreakdown(s).find((b) => b.label.includes("informal"))?.points).toBe(-12);
    const few = originSignals(plain({ commits: informal.slice(0, 4) }), NOW);
    expect(originBreakdown(few).some((b) => b.label.includes("informal"))).toBe(false);
  });

  it("reads README layout: pictograph headings, bold colon bullets and em dashes", () => {
    const words = Array.from({ length: 200 }, () => "word").join(" ");
    const readme = [
      `# ${PIC} Tool`,
      `## ${PIC} Features`,
      `## ${PIC} Install`,
      ...Array.from({ length: 6 }, (_, i) => `- **Feature ${i}**: does a thing`),
      `${words} ${DASH} ${words} ${DASH} ${DASH} ${DASH}`,
    ].join("\n");
    const s = originSignals(plain({ readme }), NOW);
    expect(s.readmePictographHeadings).toBe(3);
    expect(s.readmeBoldBullets).toBe(6);
    expect(s.readmeEmDashRate).toBeGreaterThanOrEqual(3);
    expect(originBreakdown(s).find((b) => b.label.startsWith("README"))?.points).toBe(12);
  });

  it("reads source style: pictographs in strings and comments that narrate the code", () => {
    const content = [
      ...Array.from({ length: 6 }, (_, i) => `console.log("${PIC} step ${i} done");`),
      "// Step 1: load the config",
      "// Helper function to parse input",
      "# Initialize the client",
      "// Check if the user exists",
      "// Create a new session",
      "// Define the routes",
      "// Handle the error",
      "// Example usage",
    ].join("\n");
    const s = originSignals(plain({ sourceSamples: [{ path: "src/a.ts", content }] }), NOW);
    expect(s.sourcePictographs).toBe(6);
    expect(s.narratingComments).toBeGreaterThanOrEqual(8);
    expect(originBreakdown(s).find((b) => b.label.startsWith("Source"))?.points).toBe(14);
  });

  it("measures code volume per active day and churn from commit sizes", () => {
    const commits = Array.from({ length: 10 }, (_, i) => commit(`Add part ${i}`, "solo", Math.floor(i / 2), 2000, 10));
    const s = originSignals(plain({ commits }), NOW);
    expect(s.linesPerDay).toBe(4000);
    expect(s.churn).toBeLessThan(0.08);
    const labels = originBreakdown(s).map((b) => b.label);
    expect(labels).toContain("About 4000 added lines per active day");
    expect(labels).toContain("Added code is rarely deleted or rewritten");
    // Unknown sizes (REST fallback) leave both out.
    const rest = originSignals(plain({ commits: commits.map((c) => ({ ...c, additions: null, deletions: null })) }), NOW);
    expect(rest.linesPerDay).toBeNull();
    expect(rest.churn).toBeNull();
  });

  it("finds planning docs one folder down", () => {
    const n = plain();
    const s = originSignals({ ...n, files: [...n.files, { path: "docs/PHASE_2_SUMMARY.md", size: 10 }, { path: "docs/guide.md", size: 10 }] }, NOW);
    expect(s.planningDocs).toBe(1);
  });

  it("counts workflow signals half in a repo that predates coding assistants", () => {
    const young = vibeCodedFixture();
    const old = { ...young, createdAt: "2018-01-01T00:00:00Z" };
    const trailer = (r: RepoData) => originBreakdown(originSignals(r, NOW)).find((b) => b.label.startsWith("AI tool trailers"))?.points;
    expect(trailer(young)).toBe(40);
    expect(trailer(old)).toBe(20);
    expect(classifyOrigin(old, NOW).confidence).toBeLessThan(classifyOrigin(young, NOW).confidence);
  });
});

describe("classifyOrigin", () => {
  it("lists every signal, and the points add up to the confidence", () => {
    for (const make of [normalFixture, vibeCodedFixture, () => plain()]) {
      const o = classifyOrigin(make(), NOW);
      const sum = o.signals.reduce((a, b) => a + b.points, 0);
      expect(o.confidence).toBe(Math.max(0, Math.min(100, sum)));
      expect(o.confidence).toBe(originPoints(originSignals(make(), NOW)));
      for (const sig of o.signals) {
        expect(sig.points).not.toBe(0);
        expect(sig.label.length).toBeLessThan(70);
        expect(isCleanCopy(sig.label)).toBe(true);
        expect(sig.label.charAt(0)).toBe(sig.label.charAt(0).toUpperCase());
      }
      expect(isCleanCopy(o.reason)).toBe(true);
    }
  });

  it("names the strongest signals in a vibe-coded reason", () => {
    const o = classifyOrigin(vibeCodedFixture(), NOW);
    expect(o.label).toBe("Vibe-coded");
    expect(o.reason).toMatch(/^AI tool trailers on \d+ of 30 commits/);
  });

  it("keeps a young solo repo with plain habits as made by people", () => {
    const o = classifyOrigin(plain(), NOW);
    expect(o.label).toBe("Made by people");
    expect(o.confidence).toBeLessThan(VIBE_THRESHOLD);
  });

  it("grades how far the estimate sits from the threshold", () => {
    expect(originStrength(100)).toBe("strong");
    expect(originStrength(0)).toBe("strong");
    expect(originStrength(58)).toBe("moderate");
    expect(originStrength(45)).toBe("weak");
    expect(originStrength(30)).toBe("weak");
  });
});
