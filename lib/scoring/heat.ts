import { type GenreResult, evidence, formatAgo, formatHours, plural } from "./evidence";
import type { RepoData } from "../types";
import { daysSince, finalize, interpolate, repoAgeDays, weighted } from "./signals";

/**
 * Heat: how hot the repo is right now, from days since last push, commits in the last 30
 * days (rate-adjusted for repos younger than 30 days), and mean PR merge time over the
 * last 30 merged PRs. A null merge time (the REST fallback cannot measure it) is left out
 * and the other two parts are reweighted.
 */
export function scoreHeat(data: RepoData, nowMs: number): GenreResult {
  const pushDays = daysSince(data.pushedAt, nowMs);
  const pushScore =
    pushDays === null ? 0 : interpolate(pushDays, [[1, 100], [7, 95], [30, 70], [90, 40], [365, 8], [730, 0]]);

  const commits30 = Math.max(0, data.commitsLast30Days);
  // A 10-day-old repo has only had 10 days to commit; scale to a monthly rate, but never
  // extrapolate from less than a week.
  const windowDays = Math.min(30, Math.max(7, repoAgeDays(data, nowMs)));
  const monthlyCommits = (commits30 * 30) / windowDays;
  const commitScore = interpolate(monthlyCommits, [[0, 0], [1, 20], [5, 50], [20, 80], [60, 100]]);

  const mergeHours = data.meanPrMergeHours !== null && Number.isFinite(data.meanPrMergeHours) ? Math.max(0, data.meanPrMergeHours) : null;
  const mergeScore =
    mergeHours === null ? null : interpolate(mergeHours, [[2, 100], [24, 90], [72, 75], [168, 60], [720, 30], [2160, 0]]);

  return {
    score: finalize(weighted([[pushScore, 0.35], [commitScore, 0.4], [mergeScore, 0.25]], 0)),
    evidence: evidence([
      pushDays === null ? "No push recorded" : `last push ${formatAgo(pushDays)}`,
      `${plural(commits30, "commit")} in 30 days`,
      mergeHours === null ? null : `PRs merge in ${formatHours(mergeHours)}`,
    ]),
  };
}
