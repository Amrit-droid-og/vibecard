import { NextResponse, type NextRequest } from "next/server";
import { ByokError } from "@/lib/byok/errors";
import { BYOK_MESSAGES } from "@/lib/byok/messages";
import { parseByokConfig } from "@/lib/byok/providers";
import { runDeepPass } from "@/lib/byok/deep";
import { loadDeepSources, publicResult } from "@/lib/card-data";
import { MESSAGES, ipRateLimitMessage, toUserError } from "@/lib/errors";
import { SlidingWindowLimiter, clientIp } from "@/lib/ip-limit";
import { renderCardPng } from "@/lib/render";
import { readJsonCapped, sameOrigin } from "@/lib/request-guard";
import { startOfUtcDay } from "@/lib/scoring";
import { isProductionLike, turnstileEnabled, verifyTurnstile } from "@/lib/turnstile";
import type { ApiDeepResponse } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 90;

const LIMIT_PER_HOUR = 5;
const limiter = new SlidingWindowLimiter(LIMIT_PER_HOUR, 60 * 60 * 1000);

const NO_STORE = { "Cache-Control": "no-store" };
/** Settings plus a Turnstile token fit in well under 16 KB. */
const MAX_BODY_BYTES = 16 * 1024;

function fail(error: string, status: number, extra: Record<string, string> = {}): Response {
  return NextResponse.json<ApiDeepResponse>({ ok: false, error }, { status, headers: { ...NO_STORE, ...extra } });
}

/**
 * POST /api/deep with JSON { repo, provider, model, key, baseUrl?, turnstileToken? }.
 * Order: production guard, per-IP limit, Turnstile, settings check, then GitHub and the
 * provider. The key lives only in this request: it is not logged, cached or returned, and
 * no error message contains it. The response is never cached.
 */
export async function POST(req: NextRequest) {
  if (isProductionLike() && turnstileEnabled() === false) return fail(MESSAGES.misconfigured, 500);
  const ip = clientIp(req.headers);
  const decision = limiter.check(ip);
  if (decision.allowed === false) {
    return fail(ipRateLimitMessage(decision.retryAfterMs), 429, { "Retry-After": String(Math.ceil(decision.retryAfterMs / 1000)) });
  }
  if (sameOrigin(req.headers) === false) return fail(MESSAGES.crossOrigin, 403);
  const read = await readJsonCapped(req, MAX_BODY_BYTES);
  if (read.ok === false) return fail(read.status === 413 ? read.error : BYOK_MESSAGES.badConfig, read.status);
  const body = read.body;
  const token = typeof body.turnstileToken === "string" ? body.turnstileToken : req.headers.get("x-turnstile-token");
  if (turnstileEnabled() && (await verifyTurnstile(token, ip)) === false) return fail(MESSAGES.verificationFailed, 400);
  try {
    const cfg = parseByokConfig(body);
    const src = await loadDeepSources(typeof body.repo === "string" ? body.repo : "");
    const result = await runDeepPass(cfg, publicResult(src.card), src.data, src.files, src.tree, src.truncated, startOfUtcDay(Date.now()));
    const png = await renderCardPng({ ...result, avatarDataUri: src.card.avatarDataUri });
    return NextResponse.json<ApiDeepResponse>({ ok: true, result, png: png.toString("base64") }, { headers: NO_STORE });
  } catch (err) {
    if (err instanceof ByokError) return fail(err.userMessage(), err.status);
    const { status, message, retryAfterSec } = toUserError(err);
    return fail(message, status, retryAfterSec ? { "Retry-After": String(retryAfterSec) } : {});
  }
}
