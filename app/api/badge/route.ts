import type { NextRequest } from "next/server";
import { badgeSvg } from "@/lib/badge";
import { cardCacheControl } from "@/lib/card-hash";
import { loadCard } from "@/lib/card-data";
import { toUserError } from "@/lib/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/badge?repo=owner/name (or ?owner=x&repo=y) returns the README badge as SVG.
 * Same data and caching as /api/card: immutable with a matching &v=<hash>, otherwise an
 * hour at the edge. No Turnstile: a badge is a read of an existing card.
 * Errors are plain text: 400 for a bad repo parameter, 404 "Repo not found.".
 */
export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const owner = params.get("owner");
  const repo = params.get("repo") ?? "";
  const input = owner ? `${owner}/${repo}` : repo;
  try {
    const card = await loadCard(input);
    const svg = badgeSvg(card);
    return new Response(svg, {
      status: 200,
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": cardCacheControl(params.get("v"), card),
        // The SVG never runs script, even when opened directly.
        "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    const { status, message, retryAfterSec } = toUserError(err);
    const headers: Record<string, string> = { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" };
    if (retryAfterSec) headers["Retry-After"] = String(retryAfterSec);
    return new Response(message, { status, headers });
  }
}
