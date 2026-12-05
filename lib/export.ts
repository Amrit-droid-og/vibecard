/**
 * Audit exports: a Markdown summary and a JSON document of a result. Pure and browser-safe,
 * so the download and copy buttons work without another request.
 */

import { GENRE_INFO, PILLARS, pillarScores } from "./genres";
import type { ScoreResult } from "./types";

export const ACCURACY_NOTE =
  "Scores and the origin label are heuristic estimates derived from observable repository data. They may be inaccurate and are not a judgment of the people behind the project.";
export function depthNote(depth: ScoreResult["depth"]): string {
  return depth === "deep"
    ? "This is a deep pass: 20 standard genres plus 12 code-level genres scored by an AI model with the visitor's own key. Ratings depend on the depth of analysis; a different model or sample can move scores higher or lower."
    : "This is the standard pass: 20 genres from public GitHub data, the same for everyone within a UTC day. Ratings depend on the depth of analysis; a deep pass reads source code and can move scores higher or lower.";
}

export interface AuditJson {
  repo: string;
  url: string;
  asOf: string;
  depth: ScoreResult["depth"];
  overall: number;
  chaos: number;
  archetype: string;
  verdict: string;
  origin: ScoreResult["origin"];
  pillars: { pillar: string; score: number | null }[];
  genres: { id: string; label: string; pillar: string; pass: string; score: number; evidence: string; notScored: boolean }[];
  tips: ScoreResult["tips"];
  notes: { depth: string; accuracy: string };
}

export function auditJson(r: ScoreResult, origin: string): AuditJson {
  return {
    repo: r.fullName,
    url: `${origin}/card/${r.owner}/${r.repo}`,
    asOf: r.asOf,
    depth: r.depth,
    overall: r.overall,
    chaos: r.chaos,
    archetype: r.archetype,
    verdict: r.verdict,
    origin: r.origin,
    pillars: pillarScores(r.genres).map((p) => ({ pillar: p.label, score: p.score })),
    genres: r.genres.map((g) => ({ id: g.id, label: g.label, pillar: g.pillar, pass: g.pass, score: g.score, evidence: g.evidence, notScored: r.notScored.includes(g.id) })),
    tips: r.tips,
    notes: { depth: depthNote(r.depth), accuracy: ACCURACY_NOTE },
  };
}

/** Markdown summary: headline, pillars, every genre with evidence, tips and the two notes. */
export function auditMarkdown(r: ScoreResult, origin: string): string {
  const out: string[] = [];
  out.push(`# VibeCard audit: ${r.fullName}`);
  out.push("");
  out.push(`Overall ${r.overall} out of 100 across ${r.genres.length} genres (${r.depth} pass), ${r.archetype}. ${r.verdict}`);
  if (r.origin) out.push(`Origin: ${r.origin.label}. ${r.origin.reason}.`);
  out.push(`Scored ${r.asOf.slice(0, 10)}. Card: ${origin}/card/${r.owner}/${r.repo}`);
  out.push("");
  out.push("| Pillar | Score |");
  out.push("| --- | --- |");
  for (const p of pillarScores(r.genres)) out.push(`| ${p.label} | ${p.score ?? "n/a"} |`);
  for (const pillar of PILLARS) {
    const members = r.genres.filter((g) => GENRE_INFO[g.id].pillar === pillar.id);
    if (members.length === 0) continue;
    out.push("");
    out.push(`## ${pillar.label}`);
    out.push("");
    out.push("| Genre | Score | Evidence |");
    out.push("| --- | --- | --- |");
    for (const g of members) out.push(`| ${g.label}${g.pass === "deep" ? " (deep)" : ""} | ${r.notScored.includes(g.id) ? "not scored" : g.score} | ${g.evidence.replace(/\|/g, "/")} |`);
  }
  if (r.tips.length > 0) {
    out.push("");
    out.push("## Improvements");
    out.push("");
    r.tips.forEach((t, i) => out.push(`${i + 1}. ${t.label} (${t.score}, about +${t.gain}): ${t.action}`));
  }
  out.push("");
  out.push(`Depth: ${depthNote(r.depth)}`);
  out.push("");
  out.push(`Accuracy: ${ACCURACY_NOTE}`);
  return out.join("\n");
}
