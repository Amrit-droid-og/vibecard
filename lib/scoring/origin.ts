/**
 * Origin classification: whether a repo reads as vibe-coded (mostly written with AI tools)
 * or made by people. A heuristic estimate from observable data, never proof. Each signal
 * adds or removes points; 40 or more reads as vibe-coded. Bot commits, merges, reverts and
 * dependency bumps are left out of every commit measure.
 *
 *   AI tool trailers in recent commits           +12 any, +25 at 10 percent, +40 at 30 percent
 *   assistant config files in the tree           +15 one, +20 two or more
 *   session leftovers (planning or report docs)  +6 one, +15 three or more
 *   many markdown files at the root              +5 at 8 or more
 *   uniform commit bodies (3+ bullet lines)      +6 at 25 percent, +12 at half
 *   long commit bodies (300+ characters)         +6 at 40 percent
 *   informal commit subjects (wip, typo, short)  -6 at 15 percent, -12 at 35 percent
 *   bursts of very large commits                 +10 when 30 percent of sized commits top 1500 lines
 *   code volume per active day, few authors      +5 at 1000 lines a day, +10 at 3000
 *   additions rarely deleted (low churn)         +5 when deletions are under 8 percent of additions
 *   young, large and solo                        +10 under 180 days, 150+ source files, 2 or fewer authors
 *   README style (pictograph headings, bold      up to +12
 *     colon bullets, em dashes)
 *   source style (pictographs in code,           up to +14
 *     comments that narrate the next line)
 *   merged PRs without reviews                   +5 when 10+ merged PRs average under 0.2 reviews
 *   reviewed PRs                                 -5 when merged PRs average a review or more
 *   contributor base                             -5 at 4 to 7 distinct authors, -15 at 8 or more
 *   created before mid 2022                      -10, and the workflow signals above (trailers,
 *                                                config, docs, commit bodies) count half
 *
 * Calibrated with scripts/origin-eval.ts against labelled public repos.
 */

import { isSourceFile } from "../files";
import {
  ASSISTANT_CONFIG_RE,
  BOLD_COLON_BULLET_RE,
  EM_DASH_RE,
  INFORMAL_SUBJECT_RE,
  NARRATING_COMMENT_RE,
  NESTED_PLANNING_DOC_RE,
  NEUTRAL_SUBJECT_RE,
  PICTOGRAPH_HEADING_RE,
  PICTOGRAPH_RE,
  PLANNING_DOC_RE,
  TOOL_TRAILER_RE,
} from "../origin-markers";
import type { CommitInfo, OriginClassification, OriginSignal, RepoData } from "../types";
import { isBot } from "./community-pulse";
import { evidence, plural } from "./evidence";
import { repoAgeDays } from "./signals";

export const VIBE_THRESHOLD = 40;
const ASSISTANT_ERA_MS = Date.parse("2022-06-01T00:00:00Z");
const BIG_COMMIT_LINES = 1500;
const DAY = 86_400_000;

export interface OriginSignals {
  trailerCommits: number;
  commitCount: number;
  /** Commits left after dropping bots, merges, reverts and dependency bumps. */
  authoredCount: number;
  configFiles: number;
  planningDocs: number;
  rootMarkdown: number;
  bulletBodyShare: number;
  longBodyShare: number;
  informalShare: number;
  bigCommitShare: number | null;
  /** Added lines per active day across the sized commits; null when sizes are unknown. */
  linesPerDay: number | null;
  /** Deleted lines as a share of added lines; null when sizes are unknown. */
  churn: number | null;
  youngLargeSolo: boolean;
  readmePictographHeadings: number;
  readmeBoldBullets: number;
  /** Em dashes per 1000 README words. */
  readmeEmDashRate: number;
  sourcePictographs: number;
  narratingComments: number;
  meanReviews: number | null;
  mergedPrSample: number;
  authors: number;
  preAssistantEra: boolean;
}

/** Commits that say something about who wrote the code. */
export function authoredCommits(commits: CommitInfo[]): CommitInfo[] {
  return commits.filter((c) => isBot(c.author) === false && NEUTRAL_SUBJECT_RE.test(c.message.split("\n")[0].trim()) === false);
}

function count(re: RegExp, text: string): number {
  re.lastIndex = 0;
  return (text.match(re) ?? []).length;
}

/** Message body: everything after the subject, minus trailers. */
function body(message: string): string {
  return message
    .split("\n")
    .slice(1)
    .filter((l) => /^[\w-]+:\s/.test(l.trim()) === false || /^\s*[-*]/.test(l))
    .join("\n")
    .trim();
}

export function originSignals(data: RepoData, nowMs: number): OriginSignals {
  const commits = data.commits;
  const authored = authoredCommits(commits);
  const trailerCommits = commits.filter((c) => TOOL_TRAILER_RE.test(c.message)).length;
  const configFiles = new Set(
    data.files.map((f) => ASSISTANT_CONFIG_RE.exec(f.path)?.[1]?.toLowerCase() ?? null).filter((m): m is string => m !== null),
  ).size;
  const rootMd = data.files.filter((f) => f.path.includes("/") === false && /\.md$/i.test(f.path));
  const planningDocs = rootMd.filter((f) => PLANNING_DOC_RE.test(f.path)).length + data.files.filter((f) => NESTED_PLANNING_DOC_RE.test(f.path)).length;
  const bullets = authored.filter((c) => (body(c.message).match(/^\s*[-*]\s+\S/gm) ?? []).length >= 3).length;
  const long = authored.filter((c) => body(c.message).length >= 300).length;
  const informal = authored.filter((c) => INFORMAL_SUBJECT_RE.test(c.message.split("\n")[0].trim())).length;
  const sized = authored.filter((c) => c.additions !== null && c.deletions !== null);
  const big = sized.filter((c) => (c.additions ?? 0) + (c.deletions ?? 0) >= BIG_COMMIT_LINES).length;
  const added = sized.reduce((a, c) => a + (c.additions ?? 0), 0);
  const deleted = sized.reduce((a, c) => a + (c.deletions ?? 0), 0);
  const activeDays = new Set(sized.map((c) => c.date.slice(0, 10)).filter((d) => d.length === 10)).size;
  const authors = new Set(commits.map((c) => c.author).filter((a) => a !== "unknown" && isBot(a) === false)).size;
  const sources = data.files.filter((f) => isSourceFile(f.path)).length;
  const reviewed = data.mergedPrs.filter((p) => p.reviews !== null);
  const created = data.createdAt ? Date.parse(data.createdAt) : Number.NaN;
  const readme = data.readme ?? "";
  const words = readme.split(/\s+/).filter((w) => w.length > 0).length;
  const code = data.sourceSamples.map((s) => s.content).join("\n");
  return {
    trailerCommits,
    commitCount: commits.length,
    authoredCount: authored.length,
    configFiles,
    planningDocs,
    rootMarkdown: rootMd.length,
    bulletBodyShare: authored.length === 0 ? 0 : bullets / authored.length,
    longBodyShare: authored.length === 0 ? 0 : long / authored.length,
    informalShare: authored.length === 0 ? 0 : informal / authored.length,
    bigCommitShare: sized.length < 5 ? null : big / sized.length,
    linesPerDay: sized.length < 5 || activeDays === 0 ? null : Math.round(added / activeDays),
    churn: sized.length < 5 || added === 0 ? null : deleted / added,
    youngLargeSolo: repoAgeDays(data, nowMs) < 180 && sources >= 150 && authors <= 2,
    readmePictographHeadings: count(PICTOGRAPH_HEADING_RE, readme),
    readmeBoldBullets: count(BOLD_COLON_BULLET_RE, readme),
    readmeEmDashRate: words < 150 ? 0 : (count(EM_DASH_RE, readme) * 1000) / words,
    sourcePictographs: count(PICTOGRAPH_RE, code),
    narratingComments: count(NARRATING_COMMENT_RE, code),
    meanReviews: reviewed.length === 0 ? null : reviewed.reduce((a, p) => a + (p.reviews ?? 0), 0) / reviewed.length,
    mergedPrSample: reviewed.length,
    authors,
    preAssistantEra: Number.isFinite(created) && created < ASSISTANT_ERA_MS,
  };
}

/** Each signal that moved the estimate, with its points. Labels are user-visible copy. */
export function originBreakdown(s: OriginSignals): OriginSignal[] {
  const out: OriginSignal[] = [];
  const add = (points: number, label: string) => {
    if (points !== 0) out.push({ label, points });
  };
  // Workflow signals only see the last 30 commits and today's tree. In a repo that predates
  // coding assistants they describe recent habits, not how the codebase was written, so
  // they count half.
  const recent = (points: number) => (s.preAssistantEra ? Math.round(points / 2) : points);
  const trailerShare = s.commitCount === 0 ? 0 : s.trailerCommits / s.commitCount;
  add(recent(trailerShare >= 0.3 ? 40 : trailerShare >= 0.1 ? 25 : s.trailerCommits > 0 ? 12 : 0), `AI tool trailers on ${s.trailerCommits} of ${plural(s.commitCount, "commit")}`);
  add(recent(s.configFiles >= 2 ? 20 : s.configFiles === 1 ? 15 : 0), s.configFiles === 1 ? "Assistant config file in the tree" : `${s.configFiles} assistant config files in the tree`);
  add(recent(s.planningDocs >= 3 ? 15 : s.planningDocs >= 1 ? 6 : 0), `${plural(s.planningDocs, "planning or report doc")} left in the tree`);
  add(s.rootMarkdown >= 8 ? 5 : 0, `${s.rootMarkdown} markdown files at the root`);
  add(recent(s.bulletBodyShare >= 0.5 ? 12 : s.bulletBodyShare >= 0.25 ? 6 : 0), `${Math.round(s.bulletBodyShare * 100)}% of commits have bulleted bodies`);
  add(recent(s.longBodyShare >= 0.4 ? 6 : 0), `${Math.round(s.longBodyShare * 100)}% of commits have long bodies`);
  add(s.authoredCount >= 8 ? (s.informalShare >= 0.35 ? -12 : s.informalShare >= 0.15 ? -6 : 0) : 0, `${Math.round(s.informalShare * 100)}% of commit subjects are short or informal`);
  add(s.bigCommitShare !== null && s.bigCommitShare >= 0.3 ? 10 : 0, `${Math.round((s.bigCommitShare ?? 0) * 100)}% of commits change 1500+ lines`);
  add(s.linesPerDay !== null && s.authors <= 3 ? (s.linesPerDay >= 3000 ? 10 : s.linesPerDay >= 1000 ? 5 : 0) : 0, `About ${s.linesPerDay ?? 0} added lines per active day`);
  add(s.churn !== null && s.churn < 0.08 && (s.linesPerDay ?? 0) >= 300 ? 5 : 0, "Added code is rarely deleted or rewritten");
  add(s.youngLargeSolo ? 10 : 0, "Young, large codebase from one or two authors");
  const readmeStyle = Math.min(12, (s.readmePictographHeadings >= 3 ? 6 : 0) + (s.readmeBoldBullets >= 6 ? 3 : 0) + (s.readmeEmDashRate >= 3 ? 4 : s.readmeEmDashRate >= 1.5 ? 2 : 0));
  add(readmeStyle, "README has the layout of generated docs");
  const sourceStyle = Math.min(14, (s.sourcePictographs >= 6 ? 8 : s.sourcePictographs >= 2 ? 4 : 0) + (s.narratingComments >= 8 ? 6 : s.narratingComments >= 3 ? 3 : 0));
  add(sourceStyle, "Source comments and strings follow generated patterns");
  add(s.meanReviews !== null && s.mergedPrSample >= 10 && s.meanReviews < 0.2 ? 5 : 0, `${s.mergedPrSample} merged PRs with almost no reviews`);
  add(s.meanReviews !== null && s.meanReviews >= 1 ? -5 : 0, "Merged PRs get reviewed");
  add(s.authors >= 8 ? -15 : s.authors >= 4 ? -5 : 0, `${plural(s.authors, "author")} in the last ${plural(s.commitCount, "commit")}`);
  add(s.preAssistantEra ? -10 : 0, "Started before 2022");
  return out;
}

export function originPoints(s: OriginSignals): number {
  return Math.max(0, Math.min(100, originBreakdown(s).reduce((a, b) => a + b.points, 0)));
}

/** "strong", "moderate" or "weak": how far the points sit from the threshold. */
export function originStrength(confidence: number): "strong" | "moderate" | "weak" {
  const d = Math.abs(confidence - VIBE_THRESHOLD);
  return d >= 30 ? "strong" : d >= 15 ? "moderate" : "weak";
}

/** The origin label, one factual reason line and the signals behind it. */
export function classifyOrigin(data: RepoData, nowMs: number): OriginClassification {
  const s = originSignals(data, nowMs);
  const signals = originBreakdown(s);
  const points = Math.max(0, Math.min(100, signals.reduce((a, b) => a + b.points, 0)));
  const vibe = points >= VIBE_THRESHOLD;
  const toward = signals.filter((x) => (vibe ? x.points > 0 : x.points < 0)).sort((a, b) => Math.abs(b.points) - Math.abs(a.points));
  const parts = vibe
    ? toward.slice(0, 2).map((x) => x.label)
    : [
        s.trailerCommits === 0 ? `No AI tool trailers in ${plural(s.commitCount, "commit")}` : `AI tool trailers on ${s.trailerCommits} of ${s.commitCount} commits`,
        s.configFiles === 0 ? "no assistant config" : null,
        s.authors >= 2 ? plural(s.authors, "author") : null,
        s.preAssistantEra ? "started before 2022" : null,
      ];
  return {
    label: vibe ? "Vibe-coded" : "Made by people",
    reason: evidence(parts.map((p, i) => (p && i > 0 ? p.charAt(0).toLowerCase() + p.slice(1) : p))),
    confidence: points,
    basis: "standard",
    signals,
  };
}
