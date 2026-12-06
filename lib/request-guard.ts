/**
 * Small request checks shared by the POST routes and the keyless pages.
 */

import { MESSAGES } from "./errors";
import { clientIp } from "./ip-limit";

/**
 * Cross-site POSTs are refused: when the browser sends an Origin header, its host must be
 * this site's host. Requests without Origin (server to server, curl) pass; they cannot
 * ride a visitor's browser session, and the routes hold no session anyway.
 */
export function sameOrigin(headers: Headers): boolean {
  const origin = headers.get("origin");
  if (origin === null || origin === "null") return origin === null;
  const host = (headers.get("x-forwarded-host") ?? headers.get("host") ?? "").split(",")[0].trim().toLowerCase();
  try {
    return new URL(origin).host.toLowerCase() === host;
  } catch {
    return false;
  }
}

/** Reads a JSON body of at most maxBytes; null with a message when it is too large or not JSON. */
export async function readJsonCapped(req: Request, maxBytes: number): Promise<{ ok: true; body: Record<string, unknown> } | { ok: false; status: number; error: string }> {
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > maxBytes) return { ok: false, status: 413, error: MESSAGES.tooLarge };
  let text: string;
  try {
    text = await req.text();
  } catch {
    return { ok: false, status: 400, error: MESSAGES.invalidInput };
  }
  if (Buffer.byteLength(text, "utf8") > maxBytes) return { ok: false, status: 413, error: MESSAGES.tooLarge };
  try {
    const body = JSON.parse(text) as unknown;
    if (body === null || typeof body !== "object" || Array.isArray(body)) return { ok: false, status: 400, error: MESSAGES.invalidInput };
    return { ok: true, body: body as Record<string, unknown> };
  } catch {
    return { ok: false, status: 400, error: MESSAGES.invalidInput };
  }
}

/** The caller's IP for the cold-load limit, or undefined for GitHub's image proxy (camo). */
export function coldLoadIp(headers: Headers): string | undefined {
  // README badges are fetched by GitHub's image proxy from a handful of addresses on
  // behalf of every reader; limiting it per IP would blank badges across GitHub. The
  // global quota floor in lib/github.ts still applies.
  if (/github-camo/i.test(headers.get("user-agent") ?? "")) return undefined;
  return clientIp(headers);
}
