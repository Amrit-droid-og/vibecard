import { type GenreResult, evidence, formatDays, plural } from "./evidence";
import type { RepoData } from "../types";
import { finalize, interpolate, weighted } from "./signals";

/** True for automation accounts that should not count as contributors. */
export function isBot(author: string): boolean {
  return /\[bot\]|-bot$|^bot-|dependabot|renovate|github-actions|greenkeeper|snyk-bot|^actions-user$/.test(author);
}

/**
 * Community pulse: mean issue close time over the last 30 closed issues, distinct human
 * contributors across the last 30 commits, and whether discussions are in use. Null inputs
 * (the REST fallback has no close times or discussion counts) are neutral: they drop out
 * and the remaining parts are reweighted.
 */
export function scoreCommunityPulse(data: RepoData): GenreResult {
  const closeDays = data.meanIssueCloseDays !== null && Number.isFinite(data.meanIssueCloseDays) ? Math.max(0, data.meanIssueCloseDays) : null;
  const closeScore = closeDays === null ? null : interpolate(closeDays, [[1, 100], [7, 80], [30, 55], [90, 30], [365, 5]]);

  const contributors = new Set(data.commits.map((c) => c.author).filter((a) => a !== "unknown" && isBot(a) === false)).size;
  // Curve fitted to a 30-commit window: 20 distinct people in 30 commits is a wide base.
  const contributorScore = interpolate(contributors, [[0, 0], [1, 10], [2, 30], [4, 55], [7, 75], [13, 90], [20, 100]]);

  const discussionScore = data.hasDiscussions === false ? 0 : data.discussionCount === null ? null : data.discussionCount > 0 ? 100 : 50;

  return {
    score: finalize(weighted([[closeScore, 0.4], [contributorScore, 0.4], [discussionScore, 0.2]], 0)),
    evidence: evidence([
      `${plural(contributors, "person", "people")} in the last ${plural(data.commits.length, "commit")}`,
      closeDays === null ? "issue close time unknown" : `issues close in ${formatDays(closeDays)}`,
      data.hasDiscussions ? (data.discussionCount ? plural(data.discussionCount, "discussion") : "discussions on") : "no discussions",
    ]),
  };
}
