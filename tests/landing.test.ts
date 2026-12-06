import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import gallery from "@/content/gallery.json";
import { FAQ, GALLERY_REPOS, HERO_LINE, STEPS } from "@/content/landing";
import { isCleanCopy } from "@/lib/copy-rules";

vi.mock("next/link", () => ({
  default: ({ href, children, prefetch: _p, ...rest }: { href: string; children: unknown; prefetch?: boolean }) => createElement("a", { href, ...rest }, children as never),
}));

describe("landing page", () => {
  it("renders hero, live preview, gallery, how it works and FAQ in that order", async () => {
    const { default: Home } = await import("@/app/page");
    const html = renderToString(createElement(Home));
    const order = ["Score any public GitHub repository", "Live preview", "Example cards", "How it works", "FAQ"].map((t) => html.indexOf(t));
    for (const i of order) expect(i).toBeGreaterThan(-1);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    const imgs = html.match(/<img [^>]*alt="Example VibeCard for [^"]+"/g) ?? [];
    expect(imgs.length).toBe(21); // the preview example plus 20 gallery cards
    expect(html).toContain('<label for="repo-url"');
    expect(html).not.toMatch(/trusted by|testimonial|newsletter/i);
  });

  it("gallery holds 20 well-known repos, all scored, none labelled vibe-coded", () => {
    expect(GALLERY_REPOS).toHaveLength(20);
    expect(gallery.cards.map((c) => c.repo.toLowerCase())).toEqual(GALLERY_REPOS.map((r) => r.toLowerCase()));
    for (const c of gallery.cards) {
      expect(c.notScored).toBe(0);
      expect(c.origin).toBe("Made by people");
    }
  });

  it("copy follows the content rules", () => {
    for (const s of [HERO_LINE, ...STEPS.flatMap((s) => [s.title, s.body]), ...FAQ.flatMap((f) => [f.q, f.a])]) {
      expect(isCleanCopy(s)).toBe(true);
      expect(s).not.toMatch(/[!?–—]/);
    }
    expect(FAQ.length).toBeGreaterThanOrEqual(6);
    expect(FAQ.length).toBeLessThanOrEqual(8);
  });
});

describe("sitemap and robots", () => {
  it("lists the landing page and the four sample permalinks only", async () => {
    vi.stubEnv("SITE_URL", "https://vibecard.example");
    const { default: sitemap } = await import("@/app/sitemap");
    expect(sitemap().map((e) => e.url)).toEqual([
      "https://vibecard.example/",
      "https://vibecard.example/card/expressjs/express",
      "https://vibecard.example/card/react/react",
      "https://vibecard.example/card/pallets/flask",
      "https://vibecard.example/card/BurntSushi/ripgrep",
    ]);
    const { default: robots } = await import("@/app/robots");
    expect(robots().rules).toMatchObject([{ userAgent: "*", allow: "/" }]);
    vi.unstubAllEnvs();
  });
});
