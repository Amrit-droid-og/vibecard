import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cardHash } from "@/lib/card-hash";
import { ACCURACY_NOTE, depthNote } from "@/lib/export";
import { DEEP_GENRE_IDS, GENRE_INFO } from "@/lib/genres";
import { scoreRepo } from "@/lib/scoring";
import type { CardInput } from "@/lib/types";
import { NOW, normalFixture } from "./fixtures";

/**
 * The permalink page renders the card image from the server, with the versioned src in the
 * first HTML response, whether or not Turnstile is configured. Turnstile gates the landing
 * page form only; reading an existing card never needs a token.
 */

function cardFor(input: string): CardInput {
  const [owner, repo] = input.split("/");
  return { ...scoreRepo({ ...normalFixture(), owner, name: repo, fullName: `${owner}/${repo}` }, NOW), avatarDataUri: null };
}

const loadCard = vi.fn(async (input: string) => cardFor(input));
vi.mock("@/lib/card-data", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/card-data")>()),
  loadCard: (input: string) => loadCard(input),
}));
// next/link needs the app router context, which only exists inside a running Next app.
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: unknown }) => createElement("a", { href, ...rest }, children as never),
}));

const SITE = "https://vibecard.example";
const PAGE = "@/app/card/[owner]/[repo]/page";

beforeAll(() => {
  vi.stubEnv("SITE_URL", SITE);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const STATES = [
  { name: "Turnstile unset", site: "", secret: "" },
  { name: "Turnstile set to dummy values", site: "dummy-site-key", secret: "dummy-secret" },
];

for (const state of STATES) {
  describe(`permalink page, ${state.name}`, () => {
    it("renders the card image from the server and the full meta set", async () => {
      vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", state.site);
      vi.stubEnv("TURNSTILE_SECRET_KEY", state.secret);
      vi.stubEnv("SITE_URL", SITE);
      vi.resetModules();
      // Any client or server fetch here would be a score call the page must not make.
      const fetchSpy = vi.fn(async () => new Response("unexpected", { status: 500 }));
      vi.stubGlobal("fetch", fetchSpy);

      const mod = (await import(PAGE)) as typeof import("@/app/card/[owner]/[repo]/page");
      const params = Promise.resolve({ owner: "pallets", repo: "flask" });
      const element = await mod.default({ params });
      const html = renderToString(element);
      const v = cardHash(cardFor("pallets/flask"));

      const img = /<img[^>]*src="([^"]+)"/.exec(html);
      expect(img).not.toBeNull();
      expect(img?.[1].replace(/&amp;/g, "&")).toBe(`/api/card?repo=pallets/flask&v=${v}`);
      expect(img?.[1]).toMatch(/^\/api\/card\?repo=pallets\/flask&amp;v=[0-9a-f]{12}$/);
      // The per-genre list comes from the server too, so nothing waits on a client call.
      expect(html).toContain("Pattern originality");
      const card = cardFor("pallets/flask");
      const text = html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");
      for (const g of card.genres) expect(text).toContain(g.label);
      for (const id of DEEP_GENRE_IDS) expect(text).toContain(GENRE_INFO[id].label);
      expect(text.match(/ deep pass /g)?.length ?? 0).toBeGreaterThanOrEqual(12);
      expect(text).toContain(card.origin?.label ?? "missing origin");
      expect(text).toContain(depthNote("standard"));
      expect(text).toContain(ACCURACY_NOTE);
      expect(text).toContain("Copy improvement prompt");
      expect(text).toContain("Deep pass with your own AI key");
      // The key field only appears once the visitor opens the panel.
      expect(html).not.toContain('type="password"');
      expect(html.toLowerCase()).not.toContain("turnstile");
      expect(fetchSpy).not.toHaveBeenCalled();

      const meta = await mod.generateMetadata({ params: Promise.resolve({ owner: "pallets", repo: "flask" }) });
      const og = meta.openGraph as { images: { url: string | URL; width: number; height: number; type: string }[] };
      const tw = meta.twitter as { card: string; images: { url: string | URL }[] };
      const absolute = `${SITE}/api/card?repo=pallets/flask&v=${v}`;
      expect(String(og.images[0].url)).toBe(absolute);
      expect(og.images[0]).toMatchObject({ width: 1200, height: 1200, type: "image/png" });
      expect(tw.card).toBe("summary_large_image");
      expect(meta.description).toContain("20 genres");
      expect(meta.description).toContain(card.origin?.label ?? "missing origin");
      expect(String(tw.images[0].url)).toBe(absolute);
      expect(fetchSpy).not.toHaveBeenCalled();
    });
  });
}
