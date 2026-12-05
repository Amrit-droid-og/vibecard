import { NextRequest } from "next/server";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cardHash } from "@/lib/card-hash";
import { UpstreamError } from "@/lib/errors";
import { unavailableRepoData } from "@/lib/github";
import { scoreRepo } from "@/lib/scoring";
import type { CardInput } from "@/lib/types";
import { NOW, normalFixture } from "./fixtures";

/** A fixture card relabelled as the requested repo. */
function cardFor(input: string): CardInput {
  const [owner, repo] = input.split("/");
  return { ...scoreRepo({ ...normalFixture(), owner, name: repo, fullName: `${owner}/${repo}` }, NOW), avatarDataUri: null };
}

const loadCard = vi.fn(async (input: string) => cardFor(input));
vi.mock("@/lib/card-data", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/card-data")>()),
  loadCard: (input: string) => loadCard(input),
}));

const SITE = "https://vibecard.example";

type Img = { url: string | URL; width?: number; height?: number; type?: string; alt?: string };

beforeAll(() => {
  process.env.SITE_URL = SITE;
});

afterEach(() => {
  vi.unstubAllGlobals();
  loadCard.mockImplementation(async (input: string) => cardFor(input));
});

async function metadataFor(owner: string, repo: string) {
  const { generateMetadata } = await import("@/app/card/[owner]/[repo]/page");
  return generateMetadata({ params: Promise.resolve({ owner, repo }) });
}

describe("permalink meta tags", () => {
  it("emits a full, absolute, versioned OG and Twitter set with the hash computed on the server", async () => {
    const fetchSpy = vi.fn(async () => new Response("unexpected", { status: 500 }));
    vi.stubGlobal("fetch", fetchSpy);
    const meta = await metadataFor("pallets", "flask");
    // No HTTP round trip to this deployment: the page computes the hash itself.
    expect(fetchSpy).not.toHaveBeenCalled();

    const expected = `${SITE}/api/card?repo=pallets/flask&v=${cardHash(cardFor("pallets/flask"))}`;
    const og = meta.openGraph as { title: string; description: string; url: string; images: Img[] };
    expect(og.title).toBe("pallets/flask - VibeCard");
    expect(og.description.length).toBeGreaterThan(20);
    expect(og.url).toBe(`${SITE}/card/pallets/flask`);
    expect(og.images).toHaveLength(1);
    expect(String(og.images[0].url)).toBe(expected);
    expect(og.images[0]).toMatchObject({ width: 1200, height: 1200, type: "image/png" });

    const tw = meta.twitter as { card: string; title: string; images: Img[] };
    expect(tw.card).toBe("summary_large_image");
    expect(String(tw.images[0].url)).toBe(expected);
    for (const u of [og.url, String(og.images[0].url), String(tw.images[0].url)]) {
      expect(new URL(u).origin).toBe(SITE);
    }
    for (const s of [og.title, og.description, String(og.images[0].alt)]) {
      expect(s).not.toMatch(/[!–—]/);
    }
  });

  it("falls back to an unversioned but absolute image URL when scoring fails", async () => {
    loadCard.mockImplementation(async () => {
      throw new UpstreamError();
    });
    const meta = await metadataFor("pallets", "flask");
    const og = meta.openGraph as { images: Img[] };
    expect(String(og.images[0].url)).toBe(`${SITE}/api/card?repo=pallets/flask`);
  });

  it("never versions an unavailable card, so it is not cached as immutable", async () => {
    loadCard.mockImplementation(async () => ({ ...scoreRepo(unavailableRepoData("pallets", "flask", ["GitHub GraphQL 502"]), NOW), avatarDataUri: null }));
    const meta = await metadataFor("pallets", "flask");
    const og = meta.openGraph as { images: Img[] };
    expect(String(og.images[0].url)).toBe(`${SITE}/api/card?repo=pallets/flask`);
  });
});

describe("/api/card for link-preview crawlers", () => {
  it("answers HEAD with 200 and image/png, without a body or a redirect", async () => {
    const { HEAD } = await import("@/app/api/card/route");
    const res = await HEAD(new NextRequest(`${SITE}/api/card?repo=pallets/flask`, { method: "HEAD" }));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(res.headers.get("location")).toBeNull();
    expect(res.body).toBeNull();
    expect(res.headers.get("cache-control")).toContain("s-maxage=3600");
  });

  it("caches as immutable only when v matches the current card hash", async () => {
    const { GET } = await import("@/app/api/card/route");
    const v = cardHash(cardFor("pallets/flask"));
    const hit = await GET(new NextRequest(`${SITE}/api/card?repo=pallets/flask&v=${v}`));
    expect(hit.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    const stale = await GET(new NextRequest(`${SITE}/api/card?repo=pallets/flask&v=ffffffffffff`));
    expect(stale.headers.get("cache-control")).toContain("s-maxage=3600");
    expect(stale.headers.get("cache-control")).not.toContain("immutable");
  });

  it("serves an unavailable card with 200 and a one minute cache", async () => {
    loadCard.mockImplementation(async () => ({ ...scoreRepo(unavailableRepoData("pallets", "flask", ["GitHub GraphQL 502"]), NOW), avatarDataUri: null }));
    const { GET } = await import("@/app/api/card/route");
    const res = await GET(new NextRequest(`${SITE}/api/card?repo=pallets/flask`));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(res.headers.get("cache-control")).toBe("public, s-maxage=60");
  });
});
