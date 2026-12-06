import { afterEach, describe, expect, it, vi } from "vitest";
import { badgeSvg } from "@/lib/badge";
import { COLD_LOADS_PER_WINDOW, clearCardCacheForTest, loadCard } from "@/lib/card-data";
import { IpLimitError, toUserError } from "@/lib/errors";
import { coldLoadIp, readJsonCapped, sameOrigin } from "@/lib/request-guard";
import { badgeMarkdown, badgePath } from "@/lib/share";
import { scoreRepo } from "@/lib/scoring";
import nextConfig from "../next.config";
import { NOW, normalFixture, vibeCodedFixture } from "./fixtures";

vi.mock("@/lib/github", async (orig) => {
  const real = await orig<typeof import("@/lib/github")>();
  const { normalFixture: n } = await import("./fixtures");
  return { ...real, fetchRepoDataWithFallback: async (slug: string) => ({ ...n(), fullName: slug, owner: slug.split("/")[0], name: slug.split("/")[1] }) };
});

afterEach(() => clearCardCacheForTest());

describe("request guards", () => {
  const h = (o: Record<string, string>) => new Headers(o);

  it("refuses cross-site POSTs and accepts same-site or origin-less ones", () => {
    expect(sameOrigin(h({ host: "vibecard.dev", origin: "https://vibecard.dev" }))).toBe(true);
    expect(sameOrigin(h({ host: "vibecard.dev" }))).toBe(true);
    expect(sameOrigin(h({ host: "vibecard.dev", origin: "https://evil.example" }))).toBe(false);
    expect(sameOrigin(h({ host: "vibecard.dev", origin: "null" }))).toBe(false);
    expect(sameOrigin(h({ host: "vibecard.dev", origin: "not a url" }))).toBe(false);
    expect(sameOrigin(h({ host: "internal:3000", "x-forwarded-host": "vibecard.dev", origin: "https://vibecard.dev" }))).toBe(true);
  });

  it("caps JSON bodies by declared and actual size", async () => {
    const big = JSON.stringify({ x: "a".repeat(2000) });
    expect(await readJsonCapped(new Request("http://x/", { method: "POST", body: big }), 1000)).toMatchObject({ ok: false, status: 413 });
    expect(await readJsonCapped(new Request("http://x/", { method: "POST", body: big, headers: { "content-length": "999999" } }), 1000)).toMatchObject({ ok: false, status: 413 });
    expect(await readJsonCapped(new Request("http://x/", { method: "POST", body: "[1]" }), 1000)).toMatchObject({ ok: false, status: 400 });
    expect(await readJsonCapped(new Request("http://x/", { method: "POST", body: '{"a":1}' }), 1000)).toEqual({ ok: true, body: { a: 1 } });
  });

  it("exempts GitHub's image proxy from the per-IP cold-load limit", () => {
    expect(coldLoadIp(h({ "user-agent": "github-camo (abc)", "x-real-ip": "1.2.3.4" }))).toBeUndefined();
    expect(coldLoadIp(h({ "user-agent": "Mozilla/5.0", "x-real-ip": "1.2.3.4" }))).toBe("1.2.3.4");
  });
});

describe("cold-load limit", () => {
  it("limits uncached repos per IP, never cached ones", async () => {
    for (let i = 0; i < COLD_LOADS_PER_WINDOW; i++) await loadCard(`acme/repo${i}`, { ip: "9.9.9.9" });
    const err = await loadCard("acme/one-more", { ip: "9.9.9.9" }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(IpLimitError);
    expect(toUserError(err)).toMatchObject({ status: 429 });
    expect(toUserError(err).message).toMatch(/^Rate limit reached, try again in \d+ minutes?\.$/);
    // A cached card is still served to the same IP, and another IP is unaffected.
    await expect(loadCard("acme/repo0", { ip: "9.9.9.9" })).resolves.toMatchObject({ fullName: "acme/repo0" });
    await expect(loadCard("acme/one-more", { ip: "8.8.8.8" })).resolves.toMatchObject({ fullName: "acme/one-more" });
    // Callers without an IP (scripts) are not limited.
    await expect(loadCard("acme/scripted")).resolves.toBeTruthy();
  });
});

describe("origin badge", () => {
  it("shows the origin label and links to the card", () => {
    const svg = badgeSvg(scoreRepo(vibeCodedFixture(), NOW), "origin");
    expect(svg).toContain(">Vibe-coded<");
    expect(svg).toContain("origin estimate");
    expect(badgeSvg(scoreRepo(normalFixture(), NOW), "origin")).toContain(">Made by people<");
    expect(badgePath("a", "b", null, "origin")).toBe("/api/badge?repo=a/b&type=origin");
    expect(badgeMarkdown("https://v.example", "a", "b", "origin")).toContain('src="https://v.example/api/badge?repo=a/b&type=origin"');
  });
});

describe("security headers", () => {
  it("sends a CSP without unsafe-eval in production, frame protection and HSTS", async () => {
    const rules = await nextConfig.headers!();
    const all = rules.flatMap((r) => r.headers.map((h) => [r.source, h.key, h.value] as const));
    const csp = all.find(([, k]) => k === "Content-Security-Policy");
    expect(csp?.[0]).toBe("/((?!api/).*)");
    expect(csp?.[2]).toContain("frame-ancestors 'none'");
    expect(csp?.[2]).toContain("object-src 'none'");
    expect(csp?.[2]).toContain("https://challenges.cloudflare.com");
    expect(csp?.[2]).not.toContain("unsafe-eval");
    for (const k of ["X-Content-Type-Options", "Referrer-Policy", "Permissions-Policy", "Strict-Transport-Security", "X-Frame-Options"]) {
      expect(all.some(([, key]) => key === k)).toBe(true);
    }
  });
});

describe("card hash", () => {
  it("follows the counts the card shows, not every raw change", async () => {
    const { cardHash } = await import("@/lib/card-hash");
    const r = scoreRepo(normalFixture(), NOW);
    const at = (stars: number) => cardHash({ ...r, facts: { ...(r.facts as NonNullable<typeof r.facts>), stars } });
    expect(at(252440)).toBe(at(252441));
    expect(at(252440)).not.toBe(at(262000));
    expect(at(41)).not.toBe(at(42));
  });
});
