import { NextResponse, type NextRequest } from "next/server";
import { loadCard, publicResult } from "@/lib/card-data";
import { cardVersion } from "@/lib/card-hash";
import { MESSAGES, ipRateLimitMessage, toUserError } from "@/lib/errors";
import { SlidingWindowLimiter, clientIp } from "@/lib/ip-limit";
import { isProductionLike, turnstileEnabled, verifyTurnstile } from "@/lib/turnstile";
import type { ApiScoreResponse } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const LIMIT_PER_HOUR = 10;

// Per-IP limit: 10 requests per hour per hashed IP, sliding window, swept every 10 minutes.
// Limitation: on serverless each instance has its own Map, so a client spread across
// instances (or a cold start) gets a fresh budget. This is a speed bump, not a wall.
const limiter = new SlidingWindowLimiter(LIMIT_PER_HOUR, 60 * 60 * 1000);

function plain(body: string, status: number, extra: Record<string, string> = {}): Response {
  return new Response(body, {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", ...extra },
  });
}

/**
 * Order: production guard, per-IP limit, Turnstile (when configured), then GitHub work.
 * The guard makes a production deploy without Turnstile keys refuse scoring outright
 * instead of quietly spending the token's quota on anyone who calls the route.
 */
async function respond(req: NextRequest, input: string, turnstileToken: string | null): Promise<Response> {
  if (isProductionLike() && turnstileEnabled() === false) return plain(MESSAGES.misconfigured, 500);
  const ip = clientIp(req.headers);
  const decision = limiter.check(ip);
  if (decision.allowed === false) {
    return plain(ipRateLimitMessage(decision.retryAfterMs), 429, { "Retry-After": String(Math.ceil(decision.retryAfterMs / 1000)) });
  }
  if (turnstileEnabled() && (await verifyTurnstile(turnstileToken, ip)) === false) {
    return plain(MESSAGES.verificationFailed, 400);
  }
  try {
    const card = await loadCard(input);
    return NextResponse.json<ApiScoreResponse>(
      { ok: true, result: publicResult(card), v: cardVersion(card) },
      // A cached hit spends no GitHub quota, so successful results stay edge-cacheable.
      { headers: { "Cache-Control": card.unavailable ? "public, s-maxage=60" : "public, s-maxage=3600, stale-while-revalidate=600" } },
    );
  } catch (err) {
    const { status, message, retryAfterSec } = toUserError(err);
    const headers: Record<string, string> = { "Cache-Control": "no-store" };
    if (retryAfterSec) headers["Retry-After"] = String(retryAfterSec);
    return NextResponse.json<ApiScoreResponse>({ ok: false, error: message }, { status, headers });
  }
}

/** GET /api/score?repo=owner/repo (or a full GitHub URL); Turnstile token in x-turnstile-token. */
export async function GET(req: NextRequest) {
  return respond(req, req.nextUrl.searchParams.get("repo") ?? "", req.headers.get("x-turnstile-token"));
}

/** POST /api/score with JSON body { "repo": "...", "turnstileToken": "..." }. */
export async function POST(req: NextRequest) {
  let input = "";
  let token: string | null = req.headers.get("x-turnstile-token");
  try {
    const body = (await req.json()) as { repo?: unknown; turnstileToken?: unknown };
    input = typeof body.repo === "string" ? body.repo : "";
    if (typeof body.turnstileToken === "string") token = body.turnstileToken;
  } catch {
    input = "";
  }
  return respond(req, input, token);
}
