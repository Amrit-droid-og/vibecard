/**
 * The deep pass: the 20 standard genres from the cached keyless pass, plus 12 code-level
 * genres scored by the visitor's model, blended into one 32-genre result. The overall is
 * the mean of 31 genres (chaos factor excluded). The origin label is refined with the
 * model's code-pattern estimate, weighted equally with the standard indicators.
 */

import { UNAVAILABLE_ARCHETYPE, UNAVAILABLE_VERDICT, pickArchetype } from "../archetype";
import { DEEP_GENRE_IDS, type GenreId } from "../genres";
import { genreScore, overallScore } from "../scoring";
import { VIBE_THRESHOLD } from "../scoring/origin";
import { improvementTips } from "../scoring/tips";
import type { OriginClassification, RepoData, ScoreResult, SourceSample } from "../types";
import { ByokError } from "./errors";
import { type DeepReply, parseDeepReply } from "./parse";
import { DEEP_SYSTEM, deepUserMessage } from "./prompt";
import { type ByokConfig, callProvider } from "./providers";

export const DEEP_AVERAGED = 31;

/** Refines the standard origin label with the model's likelihood (0-100). */
export function refineOrigin(standard: OriginClassification | null, reply: DeepReply["origin"]): OriginClassification | null {
  if (standard === null) return null;
  if (reply === null) return { ...standard, basis: "deep" };
  const confidence = Math.round((standard.confidence + reply.likelihood) / 2);
  const vibe = confidence >= VIBE_THRESHOLD;
  const label: OriginClassification["label"] = vibe ? "Vibe-coded" : "Made by people";
  const reason = reply.reason ?? (label === standard.label ? standard.reason : vibe ? "Code patterns point to AI tools" : "Code patterns read as hand written");
  return { label, reason, confidence, basis: "deep", signals: [...standard.signals, { label: "Code patterns read in sampled source", points: Math.round((reply.likelihood - standard.confidence) / 2) }] };
}

/** Builds the 32-genre result from the standard result and a validated reply. Pure. */
export function blendDeep(standard: ScoreResult, reply: DeepReply, data: RepoData | null, nowMs: number): ScoreResult {
  const deep = DEEP_GENRE_IDS.map((id) => genreScore(id, reply.genres[id].score, reply.genres[id].evidence));
  const genres = [...standard.genres.filter((g) => g.pass === "standard"), ...deep];
  const notScored = standard.notScored;
  const scored = genres.filter((g) => g.id !== "chaos-factor" && notScored.includes(g.id) === false);
  const { archetype, verdict } = scored.length > 0 ? pickArchetype(scored) : { archetype: UNAVAILABLE_ARCHETYPE, verdict: UNAVAILABLE_VERDICT };
  const extra: Partial<Record<GenreId, string>> = {};
  for (const id of DEEP_GENRE_IDS) if (reply.genres[id].tip) extra[id] = reply.genres[id].tip as string;
  return {
    ...standard,
    genres,
    overall: overallScore(genres),
    archetype,
    verdict,
    depth: "deep",
    origin: refineOrigin(standard.origin, reply.origin),
    tips: improvementTips(data, genres, nowMs, DEEP_AVERAGED, extra, notScored),
  };
}

/** Calls the provider and blends. Throws ByokError with a plain message on any failure. */
export async function runDeepPass(
  cfg: ByokConfig,
  standard: ScoreResult,
  data: RepoData | null,
  files: SourceSample[],
  tree: string[],
  truncated: boolean,
  nowMs: number,
): Promise<ScoreResult> {
  if (files.length === 0) throw new ByokError("noSource", 422);
  const text = await callProvider(cfg, DEEP_SYSTEM, deepUserMessage(standard, files, tree, truncated));
  return blendDeep(standard, parseDeepReply(text), data, nowMs);
}
