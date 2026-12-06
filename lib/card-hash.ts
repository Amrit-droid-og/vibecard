/**
 * Short content hash of a card. It covers what the card shows: repo name, per-genre
 * scores, overall, archetype, verdict, the not-scored list, the analysis depth, the
 * origin label and meter, and the stat strip counts. Permalinks put it in the
 * image URL (?v=...), so the URL changes only when the card content changes and a
 * matching URL can be cached as immutable.
 */

import { createHash } from "node:crypto";
import { formatCount } from "./scoring/evidence";
import type { GenreScore, ScoreResult } from "./types";

export const CARD_HASH_LENGTH = 12;

export interface HashInput extends Pick<ScoreResult, "fullName" | "overall" | "archetype" | "verdict" | "notScored"> {
  genres: Pick<GenreScore, "id" | "score">[];
  depth?: ScoreResult["depth"];
  origin?: { label: string; confidence?: number } | null;
  facts?: ScoreResult["facts"];
}

export function cardHash(r: HashInput): string {
  const payload = JSON.stringify({
    repo: r.fullName.toLowerCase(),
    genres: r.genres.map((g) => [g.id, g.score]),
    overall: r.overall,
    archetype: r.archetype,
    verdict: r.verdict,
    notScored: r.notScored ?? [],
    depth: r.depth ?? "standard",
    origin: r.origin?.label ?? null,
    originMeter: r.origin?.confidence ?? null,
    // The strip shows rounded counts ("252k"), so hash what is shown: one more star on a
    // large repo must not change the card's version.
    facts: r.facts ? [r.facts.stars, r.facts.forks, r.facts.commits30, r.facts.openIssues, r.facts.releases].map((n) => (n === null ? null : formatCount(n))) : null,
  });
  return createHash("sha256").update(payload).digest("hex").slice(0, CARD_HASH_LENGTH);
}

/** Version for a card's image URL; none for an unavailable card, which must not be cached long. */
export function cardVersion(r: ScoreResult): string | null {
  return r.unavailable ? null : cardHash(r);
}

/**
 * Cache-Control shared by /api/card and /api/badge: immutable when the requested version
 * matches the card hash, one minute for an unavailable card, otherwise an hour at the edge
 * with a day of stale-while-revalidate (scores only change at UTC midnight or on new data).
 */
export function cardCacheControl(requestedVersion: string | null, card: ScoreResult): string {
  if (card.unavailable) return "public, s-maxage=60";
  return requestedVersion !== null && requestedVersion === cardHash(card)
    ? "public, max-age=31536000, immutable"
    : "public, s-maxage=3600, stale-while-revalidate=86400";
}
