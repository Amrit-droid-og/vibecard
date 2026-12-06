/**
 * Server-side loading for /compare. Calls GitHub only through lib/card-data.ts.
 */

import { pageCallerIp } from "./request-ip";
import { loadCard, publicResult } from "./card-data";
import { MESSAGES, NotFoundError, toUserError } from "./errors";
import { parseRepoInput } from "./github";
import type { ScoreResult } from "./types";

/** One side of the comparison: nothing entered, a card, or a plain error. */
export type Side = { kind: "empty"; input: "" } | { kind: "card"; input: string; result: ScoreResult } | { kind: "error"; input: string; message: string };

/** Validates the input, then computes the card on the server. Never throws. */
export async function resolveSide(input: string): Promise<Side> {
  if (input.length === 0) return { kind: "empty", input: "" };
  let slug: string;
  try {
    const p = parseRepoInput(input);
    slug = `${p.owner}/${p.repo}`;
  } catch {
    return { kind: "error", input, message: MESSAGES.invalidInput };
  }
  try {
    return { kind: "card", input: slug, result: publicResult(await loadCard(slug, { ip: await pageCallerIp() })) };
  } catch (err) {
    if (err instanceof NotFoundError) return { kind: "error", input, message: MESSAGES.notFound };
    return { kind: "error", input, message: toUserError(err).message };
  }
}

/** First value of a search parameter, trimmed and capped at 200 characters. */
export function firstParam(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v ?? "").trim().slice(0, 200);
}
