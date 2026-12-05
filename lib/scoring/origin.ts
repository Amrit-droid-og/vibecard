/**
 * Origin classification: whether a repo reads as vibe-coded (mostly written with AI tools)
 * or made by people. A heuristic estimate from observable data, never proof. Each
 * indicator adds or removes points; 40 or more reads as vibe-coded.
 *
 *   AI tool trailers in recent commits            +12 any, +25 at 10 percent, +40 at 30 percent
 *   assistant config files in the tree            +15 one, +20 two or more
 *   session leftovers (planning docs at the root) +6 one, +15 three or more
 *   uniform commit bodies (3+ bullet lines)       +6 at 25 percent, +12 at half
 *   bursts of very large commits                  +10 when 30 percent of sized commits top 1500 lines
 *   young, large and solo                         +10 under 180 days, 150+ source files, 2 or fewer authors
 *   merged PRs without reviews                    +5 when 10+ merged PRs average under 0.2 reviews
 *   reviewed PRs                                  -5 when merged PRs average a review or more
 *   wide contributor base                         -15 at 8+ distinct authors in 30 commits
 *   created before mid 2022                       -10
 */

import { isSourceFile } from "../files";
import { ASSISTANT_CONFIG_RE, PLANNING_DOC_RE, TOOL_TRAILER_RE } from "../origin-markers";
import type { OriginClassification, RepoData } from "../types";
import { evidence, plural } from "./evidence";
import { isBot } from "./community-pulse";
import { repoAgeDays } from "./signals";

export const VIBE_THRESHOLD = 40;
const ASSISTANT_ERA_MS = Date.parse("2022-06-01T00:00:00Z");
const BIG_COMMIT_LINES = 1500;

export interface OriginSignals {
  trailerCommits: number;
  commitCount: number;
  configFiles: number;
  planningDocs: number;
  bulletBodyShare: number;
  bigCommitShare: number | null;
  youngLargeSolo: boolean;
  meanReviews: number | null;
  mergedPrSample: number;
  authors: number;
  preAssistantEra: boolean;
}

export function originSignals(data: RepoData, nowMs: number): OriginSignals {
  const commits = data.commits;
  const trailerCommits = commits.filter((c) => TOOL_TRAILER_RE.test(c.message)).length;
  const configFiles = new Set(
    data.files
      .map((f) => ASSISTANT_CONFIG_RE.exec(f.path)?.[1]?.toLowerCase() ?? null)
      .filter((m): m is string => m !== null),
  ).size;
  const planningDocs = data.files.filter((f) => f.path.includes("/") === false && PLANNING_DOC_RE.test(f.path)).length;
  const withBody = commits.filter((c) => c.message.includes("\n"));
  const bullets = withBody.filter((c) => (c.message.match(/^\s*[-*]\s+\S/gm) ?? []).length >= 3).length;
  const sized = commits.filter((c) => c.additions !== null && c.deletions !== null);
  const big = sized.filter((c) => (c.additions ?? 0) + (c.deletions ?? 0) >= BIG_COMMIT_LINES).length;
  const authors = new Set(commits.map((c) => c.author).filter((a) => a !== "unknown" && isBot(a) === false)).size;
  const sources = data.files.filter((f) => isSourceFile(f.path)).length;
  const reviewed = data.mergedPrs.filter((p) => p.reviews !== null);
  const created = data.createdAt ? Date.parse(data.createdAt) : NaN;
  return {
    trailerCommits,
    commitCount: commits.length,
    configFiles,
    planningDocs,
    bulletBodyShare: commits.length === 0 ? 0 : bullets / commits.length,
    bigCommitShare: sized.length < 5 ? null : big / sized.length,
    youngLargeSolo: repoAgeDays(data, nowMs) < 180 && sources >= 150 && authors <= 2,
    meanReviews: reviewed.length === 0 ? null : reviewed.reduce((a, p) => a + (p.reviews ?? 0), 0) / reviewed.length,
    mergedPrSample: reviewed.length,
    authors,
    preAssistantEra: Number.isFinite(created) && created < ASSISTANT_ERA_MS,
  };
}

/** Points from the indicators; see the table at the top of the file. */
export function originPoints(s: OriginSignals): number {
  let p = 0;
  const trailerShare = s.commitCount === 0 ? 0 : s.trailerCommits / s.commitCount;
  if (trailerShare >= 0.3) p += 40;
  else if (trailerShare >= 0.1) p += 25;
  else if (s.trailerCommits > 0) p += 12;
  if (s.configFiles >= 2) p += 20;
  else if (s.configFiles === 1) p += 15;
  if (s.planningDocs >= 3) p += 15;
  else if (s.planningDocs >= 1) p += 6;
  if (s.bulletBodyShare >= 0.5) p += 12;
  else if (s.bulletBodyShare >= 0.25) p += 6;
  if (s.bigCommitShare !== null && s.bigCommitShare >= 0.3) p += 10;
  if (s.youngLargeSolo) p += 10;
  if (s.meanReviews !== null && s.mergedPrSample >= 10 && s.meanReviews < 0.2) p += 5;
  if (s.meanReviews !== null && s.meanReviews >= 1) p -= 5;
  if (s.authors >= 8) p -= 15;
  if (s.preAssistantEra) p -= 10;
  return Math.max(0, Math.min(100, p));
}

/** The origin label and one factual reason line for the standard pass. */
export function classifyOrigin(data: RepoData, nowMs: number): OriginClassification {
  const s = originSignals(data, nowMs);
  const points = originPoints(s);
  const vibe = points >= VIBE_THRESHOLD;
  const parts = vibe
    ? [
        s.trailerCommits > 0 ? `AI tool trailers on ${s.trailerCommits} of ${plural(s.commitCount, "commit")}` : null,
        s.configFiles > 0 ? (s.configFiles === 1 ? "assistant config file" : `${s.configFiles} assistant config files`) : null,
        s.planningDocs > 0 ? plural(s.planningDocs, "session note") : null,
        s.bulletBodyShare >= 0.25 ? "uniform commit bodies" : null,
        s.bigCommitShare !== null && s.bigCommitShare >= 0.3 ? "large commit bursts" : null,
        s.youngLargeSolo ? "young, large, solo" : null,
      ]
    : [
        s.trailerCommits === 0 ? `No AI tool trailers in ${plural(s.commitCount, "commit")}` : `AI tool trailers on ${s.trailerCommits} of ${s.commitCount} commits`,
        s.configFiles === 0 ? "no assistant config" : null,
        s.authors >= 2 ? plural(s.authors, "author") : null,
        s.preAssistantEra ? "started before 2022" : null,
      ];
  return { label: vibe ? "Vibe-coded" : "Made by people", reason: evidence(parts), confidence: points, basis: "standard" };
}
