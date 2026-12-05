import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { compareCards, compareSummary, formatDelta, gapLine, topGaps } from "@/lib/compare";
import { NotFoundError } from "@/lib/errors";
import { scoreRepo } from "@/lib/scoring";
import { badgeMarkdown, comparePath } from "@/lib/share";
import type { CardInput, RepoData } from "@/lib/types";
import { NOW, normalFixture, youngFixture } from "./fixtures";

function cardFor(input: string, base: RepoData = normalFixture()): CardInput {
  const [owner, repo] = input.split("/");
  return { ...scoreRepo({ ...base, owner, name: repo, fullName: `${owner}/${repo}` }, NOW), avatarDataUri: null };
}

const MISSING = "acme/nothing-here";
const loadCard = vi.fn(async (input: string) => {
  if (input === MISSING) throw new NotFoundError();
  return cardFor(input, input.startsWith("young/") ? youngFixture() : normalFixture());
});
vi.mock("@/lib/card-data", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/card-data")>()),
  loadCard: (input: string) => loadCard(input),
}));
vi.mock("next/link", () => ({
  default: ({ href, children, prefetch: _p, ...rest }: { href: string; children: unknown; prefetch?: boolean }) =>
    createElement("a", { href, ...rest }, children as never),
}));

const { default: ComparePage, generateMetadata } = await import("@/app/compare/page");

async function render(params: Record<string, string>): Promise<string> {
  const fetchSpy = vi.fn(async () => new Response("unexpected", { status: 500 }));
  vi.stubGlobal("fetch", fetchSpy);
  const html = renderToString(await ComparePage({ searchParams: Promise.resolve(params) }));
  // Everything is computed on the server through loadCard; no API or GitHub call from here.
  expect(fetchSpy).not.toHaveBeenCalled();
  return html;
}

const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");

afterEach(() => {
  loadCard.mockClear();
  vi.unstubAllGlobals();
});

describe("compareCards", () => {
  const a = cardFor("young/app", youngFixture());
  const b = cardFor("acme/widget");
  const c = compareCards(a, b);

  it("lines up all 20 standard genres with deltas and both evidence lines", () => {
    expect(c.rows).toHaveLength(20);
    for (const r of c.rows) {
      expect(r.delta).toBe(r.b - r.a);
      expect(r.evidenceA.length).toBeGreaterThan(0);
      expect(r.evidenceB.length).toBeGreaterThan(0);
    }
    expect(c.overallDelta).toBe(b.overall - a.overall);
    expect(c.rows.find((r) => r.id === "chaos-factor")?.neutral).toBe(true);
  });

  it("counts leads over the 19 ranked genres and finds the widest gap", () => {
    expect(c.aLeads + c.bLeads).toBeLessThanOrEqual(19);
    const ranked = c.rows.filter((r) => r.neutral === false);
    expect(c.widest).not.toBeNull();
    expect(Math.abs(c.widest?.delta ?? 0)).toBe(Math.max(...ranked.map((r) => Math.abs(r.delta))));
  });

  it("ties cleanly when both sides are the same repo", () => {
    const same = compareCards(b, b);
    expect(same.overallDelta).toBe(0);
    expect(same.aLeads).toBe(0);
    expect(same.bLeads).toBe(0);
    expect(same.widest).toBeNull();
    expect(compareSummary(b, b, same)).toBe(`acme/widget and acme/widget tie at ${b.overall} overall. acme/widget is ahead in 0 of 19 genres, acme/widget in 0.`);
  });

  it("formats deltas with a sign and no dashes", () => {
    expect(formatDelta(12)).toBe("+12");
    expect(formatDelta(-5)).toBe("-5");
    expect(formatDelta(0)).toBe("0");
  });

  it("lists the widest gaps first, leaving out chaos factor and ties", () => {
    const gaps = topGaps(c, 5);
    for (let i = 1; i < gaps.length; i++) expect(Math.abs(gaps[i - 1].delta)).toBeGreaterThanOrEqual(Math.abs(gaps[i].delta));
    expect(gaps.some((g) => g.neutral || g.delta === 0)).toBe(false);
    expect(topGaps(compareCards(b, b))).toEqual([]);
    if (gaps[0]) expect(gapLine(a, b, gaps[0])).toMatch(/^[A-Z].+ leads by \d+$/);
  });

  it("keeps not-scored genres out of the leads", () => {
    const partial = { ...b, notScored: ["security-posture" as const] };
    const p = compareCards(a, partial);
    expect(p.rows.find((r) => r.id === "security-posture")?.notScoredB).toBe(true);
    expect(p.aLeads + p.bLeads).toBeLessThanOrEqual(18);
  });
});

describe("/compare page", () => {
  it("renders both cards, the overlay radar and every genre with evidence", async () => {
    const html = await render({ a: "young/app", b: "github.com/acme/widget" });
    const a = cardFor("young/app", youngFixture());
    const b = cardFor("acme/widget");
    const t = text(html);
    expect(loadCard).toHaveBeenCalledWith("young/app");
    expect(loadCard).toHaveBeenCalledWith("acme/widget");
    expect(t).toContain(a.archetype);
    expect(t).toContain(b.archetype);
    expect(t).toContain(b.verdict);
    for (const g of b.genres) {
      expect(t).toContain(g.label);
      expect(t).toContain(g.evidence);
    }
    expect(t).toContain(formatDelta(b.overall - a.overall));
    expect(t).toContain(b.origin?.label ?? "missing origin");
    expect(t).toContain(b.origin?.reason ?? "missing reason");
    if (a.tips.length + b.tips.length > 0) expect(t).toContain("Top improvements");
    const c = compareCards(a, b);
    for (const g of topGaps(c)) expect(t).toContain(gapLine(a, b, g));
    // Two shapes on one radar.
    expect(html.match(/class="radar-shape"/g)).toHaveLength(2);
    expect(html).toContain(`href="/card/acme/widget"`);
    expect(html).toContain(`href="/compare?a=acme/widget&amp;b=young/app"`);
    expect(html.toLowerCase()).not.toContain("turnstile");
  });

  it("shows a plain error for a missing repo and keeps the other side", async () => {
    const t = text(await render({ a: "acme/widget", b: MISSING }));
    expect(t).toContain("Repo not found.");
    expect(t).toContain("acme/widget scores");
    expect(t).toContain("Fix the other repo to compare.");
  });

  it("shows a plain error for invalid input without calling GitHub for it", async () => {
    const t = text(await render({ a: "not a repo", b: "acme/widget" }));
    expect(t).toContain("Enter a public GitHub repo URL, for example github.com/vercel/next.js.");
    expect(loadCard).toHaveBeenCalledTimes(1);
    expect(loadCard).toHaveBeenCalledWith("acme/widget");
  });

  it("asks for a second repo when only one is given", async () => {
    const t = text(await render({ a: "acme/widget" }));
    expect(t).toContain("Enter a second repo to compare.");
  });

  it("offers sample pairs and loads nothing when empty", async () => {
    const html = await render({});
    expect(loadCard).not.toHaveBeenCalled();
    expect(html).toContain(`href="/compare?a=expressjs/express&amp;b=pallets/flask"`);
  });

  it("keeps visible copy within the rules", async () => {
    const t = text(await render({ a: "young/app", b: "acme/widget" }));
    expect(t).not.toMatch(/[!–—]/);
    expect(t).not.toMatch(/(\bA\.I\.|\b(LLM|GPT|Claude|Copilot|agent|vibe coding|machine learning|neural)\b)/i);
    expect(t).not.toMatch(/\b(robust|seamless|powerful|amazing|beautiful|leverage)\b/i);
  });

  it("titles the page with both repos", async () => {
    const meta = await generateMetadata({ searchParams: Promise.resolve({ a: "a/b", b: "c/d" }) });
    expect(meta.title).toBe("Compare a/b and c/d - VibeCard");
  });
});

describe("share helpers", () => {
  it("builds compare links and a README snippet without exclamation marks", () => {
    expect(comparePath("a/b")).toBe("/compare?a=a/b");
    expect(comparePath(null)).toBe("/compare");
    const snippet = badgeMarkdown("https://vibecard.example", "pallets", "flask");
    expect(snippet).toBe(
      '<a href="https://vibecard.example/card/pallets/flask"><img src="https://vibecard.example/api/badge?repo=pallets/flask" alt="VibeCard score for pallets/flask"></a>',
    );
    expect(snippet).not.toContain("!");
  });
});
