/**
 * Glue between the data layer and the scoring layer, used by the API routes and the
 * permalink page. Results are cached per repo per UTC day. Scores are computed against UTC
 * midnight. A card is stable within a UTC day and changes when the repo's GitHub data
 * changes. An unavailable card (GitHub could not be read) is kept for one minute only.
 */

import { LruCache, singleFlight } from "./cache";
import { NotFoundError, UpstreamError } from "./errors";
import { fetchDeepSources, fetchRepoDataWithFallback, parseRepoInput } from "./github";
import { scoreRepo, startOfUtcDay } from "./scoring";
import type { CardInput, RepoData, ScoreResult, SourceSample } from "./types";

const resultCache = new LruCache<CardInput>(500, 60 * 60 * 1000);
/** RepoData behind each cached card, so the deep pass reuses the same fetch. */
const dataCache = new LruCache<RepoData>(200, 60 * 60 * 1000);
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
    if (card.unavailable === false) dataCache.set(key, data);
    return card;
  });
}

export interface DeepSources {
  card: CardInput;
  data: RepoData;
  files: SourceSample[];
  tree: string[];
  truncated: boolean;
}

/**
 * The standard card plus bounded source text for the deep pass. GitHub is read through
 * loadCard (cached per UTC day) and raw file fetches through safe-fetch; nothing here sees
 * the visitor's model key.
 */
export async function loadDeepSources(input: string): Promise<DeepSources> {
  const { owner, repo } = parseRepoInput(input);
  const asOf = startOfUtcDay(Date.now());
  const key = `${owner}/${repo}`.toLowerCase() + `@${asOf}`;
  const card = await loadCard(input);
  if (card.unavailable) throw new UpstreamError();
  let data = dataCache.get(key);
  if (data === undefined) {
    data = await fetchRepoDataWithFallback(`${owner}/${repo}`, asOf);
    if (data.unavailable) throw new UpstreamError();
    dataCache.set(key, data);
  }
  if (data.headOid === null) throw new NotFoundError();
  const src = await fetchDeepSources(data.owner, data.name, data.headOid, data.files);
  return { card, data, ...src };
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
  dataCache.clear();
}
