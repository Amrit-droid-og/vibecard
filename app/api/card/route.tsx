import type { NextRequest } from "next/server";
import { cardCacheControl } from "@/lib/card-hash";
import { coldLoadIp } from "@/lib/request-guard";
import { loadCard } from "@/lib/card-data";
import { toUserError } from "@/lib/errors";
import { renderCardPng } from "@/lib/render";

// nodejs runtime: the renderer reads the bundled fonts from /assets on disk.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/card?repo=owner/name (or ?owner=x&repo=y) returns the 1200x1200 PNG.
 * With &v=<hash> matching the current card hash the response is cached as immutable;
 * otherwise it is edge-cached for an hour (s-maxage=3600). Reads of a card never need a
 * Turnstile token: Turnstile gates the landing page form, not existing cards. When GitHub
 * cannot be read the route still answers 200 with a card whose genres are all not scored.
 */
export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const owner = params.get("owner");
  const repo = params.get("repo") ?? "";
  const input = owner ? `${owner}/${repo}` : repo;
  try {
    const card = await loadCard(input, { ip: coldLoadIp(req.headers) });
    const png = await renderCardPng(card);
    return new Response(new Uint8Array(png), {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Content-Length": String(png.length),
        "Cache-Control": cardCacheControl(params.get("v"), card),
        "Content-Disposition": `inline; filename="${card.owner}-${card.repo}-vibecard.png"`,
      },
    });
  } catch (err) {
    const { status, message, retryAfterSec } = toUserError(err);
    const headers: Record<string, string> = { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" };
    if (retryAfterSec) headers["Retry-After"] = String(retryAfterSec);
    return new Response(message, { status, headers });
  }
}

/** HEAD for link-preview crawlers: same status and headers as GET, no body, no redirect. */
export async function HEAD(req: NextRequest) {
  const res = await GET(req);
  return new Response(null, { status: res.status, headers: res.headers });
}
