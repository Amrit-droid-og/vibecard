/**
 * Browser-safe helpers for calling /api/score. No secrets and no server imports: this file
 * is bundled into client components.
 */

import { MESSAGES } from "./errors";
import type { ApiScoreResponse } from "./types";

/** Reads either the JSON body or a plain-text error body (429 and 400 are plain text). */
export async function readScoreResponse(res: Response): Promise<ApiScoreResponse> {
  const type = res.headers.get("content-type") ?? "";
  if (type.includes("application/json")) {
    try {
      return (await res.json()) as ApiScoreResponse;
    } catch {
      return { ok: false, error: MESSAGES.network };
    }
  }
  const text = (await res.text()).trim();
  return { ok: false, error: text.length > 0 && text.length < 200 ? text : MESSAGES.network };
}

/** Site key for Turnstile; empty when the widget is off. Inlined at build time. */
export const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";
