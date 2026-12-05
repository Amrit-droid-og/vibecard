/**
 * Cloudflare Turnstile check for the scoring endpoint. Off unless both
 * NEXT_PUBLIC_TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY are set, so local dev needs
 * nothing. In production both keys are required: /api/score refuses to run without them.
 */

import { safeFetchJson } from "./safe-fetch";

export const SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/** True on Vercel or in a production build (next start). */
export function isProductionLike(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env.VERCEL) || env.NODE_ENV === "production";
}

export function turnstileEnabled(): boolean {
  const site = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";
  const secret = process.env.TURNSTILE_SECRET_KEY ?? "";
  return site.trim().length > 0 && secret.trim().length > 0;
}

/** True only when Cloudflare confirms the token. Missing token or any failure is false. */
export async function verifyTurnstile(token: string | null, ip: string | null): Promise<boolean> {
  if (token === null || token.trim().length === 0 || token.length > 4096) return false;
  const body = new URLSearchParams({ secret: process.env.TURNSTILE_SECRET_KEY ?? "", response: token });
  if (ip && ip !== "unknown") body.set("remoteip", ip);
  const res = await safeFetchJson<{ success?: boolean }>(SITEVERIFY_URL, {
    method: "POST",
    body,
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    label: "turnstile",
  });
  return res.ok && res.data.success === true;
}
