/**
 * Strict validation of the model's JSON reply. Every one of the 12 genres must be present
 * with a numeric score; scores are clamped to 0-100 and rounded, and text is passed through
 * the copy sanitizer so nothing off-rule reaches the page or the card.
 */

import { sanitizeCopy } from "../copy-rules";
import { DEEP_GENRE_IDS, type DeepGenreId } from "../genres";
import { EVIDENCE_MAX } from "../scoring/evidence";
import { ByokError } from "./errors";

export interface DeepGenreReply {
  score: number;
  evidence: string;
  tip: string | null;
}

export interface DeepReply {
  genres: Record<DeepGenreId, DeepGenreReply>;
  origin: { likelihood: number; reason: string | null } | null;
}

/** Fallback evidence when the model's text was empty or off-rule. */
export const DEEP_EVIDENCE_FALLBACK = "Scored from sampled source files";

/** Pulls the outermost JSON object out of a reply that may carry fences or stray text. */
export function extractJson(text: string): unknown {
  const t = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const start = t.indexOf("{");
  const end = t.lastIndexOf("}");
  if (start === -1 || end <= start) throw new ByokError("badReply", 502);
  try {
    return JSON.parse(t.slice(start, end + 1));
  } catch {
    throw new ByokError("badReply", 502);
  }
}

function clampScore(v: unknown): number | null {
  const n = typeof v === "string" ? Number(v) : v;
  if (typeof n !== "number" || Number.isFinite(n) === false) return null;
  return Math.round(Math.min(100, Math.max(0, n)));
}

export function parseDeepReply(text: string): DeepReply {
  const json = extractJson(text) as { genres?: Record<string, unknown>; origin?: Record<string, unknown> };
  if (json === null || typeof json !== "object" || json.genres === null || typeof json.genres !== "object") throw new ByokError("badReply", 502);
  const genres = {} as Record<DeepGenreId, DeepGenreReply>;
  for (const id of DEEP_GENRE_IDS) {
    const g = json.genres[id] as { score?: unknown; evidence?: unknown; tip?: unknown } | undefined;
    const score = g && typeof g === "object" ? clampScore(g.score) : null;
    if (score === null) throw new ByokError("badReply", 502);
    genres[id] = {
      score,
      evidence: sanitizeCopy(g?.evidence, EVIDENCE_MAX) ?? DEEP_EVIDENCE_FALLBACK,
      tip: sanitizeCopy(g?.tip, 140),
    };
  }
  const o = json.origin;
  const likelihood = o && typeof o === "object" ? clampScore(o.likelihood) : null;
  return { genres, origin: likelihood === null ? null : { likelihood, reason: sanitizeCopy(o?.reason, EVIDENCE_MAX) } };
}
