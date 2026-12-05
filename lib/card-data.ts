/**
 * Glue between the data layer and the scoring layer, used by the API routes and the
 * permalink page. Results are cached per repo per UTC day. Scores are computed against UTC
 * midnight. A card is stable within a UTC day and changes when the repo's GitHub data
 * changes. An unavailable card (GitHub could not be read) is kept for one minute only.
 */

import { LruCache, singleFlight } from "./cache";
import { fetchRepoDataWithFallback, parseRepoInput } from "./github";
import { scoreRepo, startOfUtcDay } from "./scoring";
import type { CardInput, ScoreResult } from "./types";

const resultCache = new LruCache<CardInput>(500, 60 * 60 * 1000);
const unavailableCache = new LruCache<CardInput>(200, 60 * 1000);
const inflight = new Map<string, Promise<CardInput>>();

/** Parses any accepted repo input, fetches, scores and caches. Throws typed errors from lib/errors. */
export async function loadCard(input: string): Promise<CardInput> {
  const { owner, repo } = parseRepoInput(input);
  const asOf = startOfUtcDay(Date.now());
  const key = `${owner}/${repo}`.toLowerCase() + `@${asOf}`;
  const hit = resultCache.get(key) ?? unavailableCache.get(key);
  if (hit) return hit;
  return singleFlight(inflight, key, async () => {
    const data = await fetchRepoDataWithFallback(`${owner}/${repo}`, asOf);
    const card: CardInput = { ...scoreRepo(data, asOf), avatarDataUri: data.avatarDataUri };
    (card.unavailable ? unavailableCache : resultCache).set(key, card);
    return card;
  });
}

/** The card without the embedded avatar, for JSON responses and client components. */
export function publicResult(card: CardInput): ScoreResult {
  const { avatarDataUri: _avatar, ...result } = card;
  return result;
}

/** Test hook. */
export function clearCardCacheForTest(): void {
  resultCache.clear();
  unavailableCache.clear();
}
