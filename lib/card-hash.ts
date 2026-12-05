/**
 * Short content hash of a card. It covers what the card shows: repo name, per-genre
 * scores, overall, archetype, verdict and the not-scored list. Permalinks put it in the
 * image URL (?v=...), so the URL changes only when the card content changes and a
 * matching URL can be cached as immutable.
 */

import { createHash } from "node:crypto";
import type { ScoreResult } from "./types";

export const CARD_HASH_LENGTH = 12;

export function cardHash(r: Pick<ScoreResult, "fullName" | "genres" | "overall" | "archetype" | "verdict" | "notScored">): string {
  const payload = JSON.stringify({
    repo: r.fullName.toLowerCase(),
    genres: r.genres.map((g) => [g.id, g.score]),
    overall: r.overall,
    archetype: r.archetype,
    verdict: r.verdict,
    notScored: r.notScored ?? [],
  });
  return createHash("sha256").update(payload).digest("hex").slice(0, CARD_HASH_LENGTH);
}

/** Version for a card's image URL; none for an unavailable card, which must not be cached long. */
export function cardVersion(r: ScoreResult): string | null {
  return r.unavailable ? null : cardHash(r);
}

/**
 * Cache-Control for a card response: immutable when the requested version matches, one
 * minute for an unavailable card, otherwise an hour at the edge.
 */
export function cardCacheControl(requestedVersion: string | null, card: ScoreResult): string {
  if (card.unavailable) return "public, s-maxage=60";
  return requestedVersion !== null && requestedVersion === cardHash(card)
    ? "public, max-age=31536000, immutable"
    : "public, s-maxage=3600, stale-while-revalidate=600";
}
