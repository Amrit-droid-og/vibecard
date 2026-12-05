import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { badgeLabel, badgeSegments, badgeSvg } from "@/lib/badge";
import { cardHash } from "@/lib/card-hash";
import { NotFoundError, RateLimitError } from "@/lib/errors";
import { unavailableRepoData } from "@/lib/github";
import { scoreRepo } from "@/lib/scoring";
import type { CardInput } from "@/lib/types";
import { NOW, normalFixture, zeroDataFixture } from "./fixtures";

function cardFor(input: string, base = normalFixture()): CardInput {
  const [owner, repo] = input.split("/");
  return { ...scoreRepo({ ...base, owner, name: repo, fullName: `${owner}/${repo}` }, NOW), avatarDataUri: null };
}

const loadCard = vi.fn(async (input: string) => cardFor(input));
vi.mock("@/lib/card-data", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/card-data")>()),
  loadCard: (input: string) => loadCard(input),
}));

const { GET } = await import("@/app/api/badge/route");

const req = (qs: string) => new NextRequest(`http://localhost/api/badge?${qs}`);

afterEach(() => {
  loadCard.mockImplementation(async (input: string) => cardFor(input));
  vi.unstubAllEnvs();
});

describe("badge SVG", () => {
  it("shows the product name, the score out of 100 and the archetype", () => {
    const card = cardFor("pallets/flask");
    const svg = badgeSvg(card);
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
    expect(svg.endsWith("</svg>")).toBe(true);
    expect(svg).toContain(">vibecard</text>");
    expect(svg).toContain(`>${card.overall}/100</text>`);
    expect(svg).toContain(`>${card.archetype}</text>`);
    expect(svg).toContain(`<title>VibeCard for pallets/flask: ${card.overall}/100, ${card.archetype}</title>`);
    expect(svg).not.toMatch(/<script|on\w+=/i);
    const width = Number(/width="(\d+)"/.exec(svg)?.[1]);
    expect(width).toBeGreaterThan(150);
    expect(width).toBeLessThan(400);
  });

  it("colors the score like the card", () => {
    const at = (overall: number) => badgeSegments({ overall, archetype: "The quiet utility", unavailable: false })[1].bg;
    expect(at(39)).toBe("#ef4444");
    expect(at(40)).toBe("#f59e0b");
    expect(at(70)).toBe("#f59e0b");
    expect(at(71)).toBe("#22c55e");
  });

  it("escapes text and says not scored for an unavailable card", () => {
    const svg = badgeSvg({ fullName: "a/b<c>", overall: 50, archetype: "x", unavailable: true });
    expect(svg).toContain("a/b&lt;c&gt;");
    expect(svg).toContain(">not scored</text>");
    expect(svg).not.toContain("/100");
  });

  it("keeps every visible string within the copy rules", () => {
    for (const make of [normalFixture, zeroDataFixture]) {
      const card = cardFor("acme/widget", make());
      for (const s of [...badgeSegments(card).map((x) => x.text), badgeLabel(card)]) {
        expect(s).not.toMatch(/[!–—]/);
        expect(s).not.toMatch(/\b(AI|LLM|GPT|Claude|Copilot|agent|prompt|neural)\b/i);
        expect(s).not.toMatch(/\b(robust|seamless|powerful|amazing|beautiful|elevate)\b/i);
      }
    }
  });
});

describe("/api/badge", () => {
  it("returns image/svg+xml with hour-long edge caching", async () => {
    const res = await GET(req("repo=pallets/flask"));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/svg+xml; charset=utf-8");
    expect(res.headers.get("cache-control")).toBe("public, s-maxage=3600, stale-while-revalidate=86400");
    expect(res.headers.get("content-security-policy")).toContain("default-src 'none'");
    expect(await res.text()).toContain("<svg");
    expect(loadCard).toHaveBeenCalledWith("pallets/flask");
  });

  it("is immutable when v matches the card hash, and not otherwise", async () => {
    const v = cardHash(cardFor("pallets/flask"));
    expect((await GET(req(`repo=pallets/flask&v=${v}`))).headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    expect((await GET(req("repo=pallets/flask&v=000000000000"))).headers.get("cache-control")).not.toContain("immutable");
  });

  it("accepts owner and repo as separate parameters", async () => {
    await GET(req("owner=pallets&repo=flask"));
    expect(loadCard).toHaveBeenLastCalledWith("pallets/flask");
  });

  it("returns a plain 400 for an invalid repo parameter", async () => {
    loadCard.mockImplementation(async (input: string) => {
      const { parseRepoInput } = await import("@/lib/github");
      parseRepoInput(input);
      return cardFor(input);
    });
    for (const qs of ["", "repo=", "repo=not-a-repo", "repo=-bad/owner", "repo=space%20here/x"]) {
      const res = await GET(req(qs));
      expect(res.status).toBe(400);
      expect(res.headers.get("content-type")).toContain("text/plain");
      expect(await res.text()).toBe("Enter a public GitHub repo URL, for example github.com/vercel/next.js.");
    }
  });

  it("returns a plain 404 for a missing repo", async () => {
    loadCard.mockImplementation(async () => {
      throw new NotFoundError();
    });
    const res = await GET(req("repo=acme/nothing-here"));
    expect(res.status).toBe(404);
    expect(res.headers.get("content-type")).toContain("text/plain");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.text()).toBe("Repo not found.");
  });

  it("passes a GitHub rate limit through as a plain 429", async () => {
    loadCard.mockImplementation(async () => {
      throw new RateLimitError(Date.now() + 5 * 60_000);
    });
    const res = await GET(req("repo=pallets/flask"));
    expect(res.status).toBe(429);
    expect(await res.text()).toMatch(/^GitHub rate limit reached, try again in \d+ minutes?\.$/);
  });

  it("needs no Turnstile token even when Turnstile is configured", async () => {
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "site");
    vi.stubEnv("TURNSTILE_SECRET_KEY", "secret");
    vi.stubEnv("NODE_ENV", "production");
    expect((await GET(req("repo=pallets/flask"))).status).toBe(200);
  });

  it("serves an unavailable card as a not scored badge with a one minute cache", async () => {
    loadCard.mockImplementation(async () => ({ ...scoreRepo(unavailableRepoData("pallets", "flask", ["GitHub GraphQL 502"]), NOW), avatarDataUri: null }));
    const res = await GET(req("repo=pallets/flask"));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("public, s-maxage=60");
    expect(await res.text()).toContain(">not scored</text>");
  });
});
