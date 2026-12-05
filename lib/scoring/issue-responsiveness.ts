import type { RepoData } from "../types";
import { type GenreResult, evidence, formatCount, formatDays } from "./evidence";
import { finalize, interpolate, weighted } from "./signals";

/**
 * Issue responsiveness: mean close time of recently closed issues, the share of all issues
 * that are closed, and how much of the open backlog has gone stale (no update in 180 days).
 * A repo with no issues at all scores 50: nothing to respond to.
 */
export function scoreIssueResponsiveness(data: RepoData): GenreResult {
  const open = Math.max(0, data.openIssueCount);
  const closed = Math.max(0, data.closedIssueCount);
  if (open + closed === 0) return { score: 50, evidence: "No issues filed" };
  const closeDays = data.meanIssueCloseDays !== null && Number.isFinite(data.meanIssueCloseDays) ? Math.max(0, data.meanIssueCloseDays) : null;
  const ratio = closed / (open + closed);
  const stale = Math.min(data.staleOpenIssueCount, open);

  const closeScore = closeDays === null ? null : interpolate(closeDays, [[1, 100], [7, 85], [30, 60], [90, 35], [365, 5]]);
  const ratioScore = interpolate(ratio, [[0, 0], [0.5, 40], [0.8, 80], [0.95, 100]]);
  const staleScore = open === 0 ? 100 : 100 * (1 - stale / open);

  return {
    score: finalize(weighted([[closeScore, 0.4], [ratioScore, 0.3], [staleScore, 0.3]], 50)),
    evidence: evidence([
      `${Math.round(ratio * 100)}% of ${formatCount(open + closed)} issues closed`,
      closeDays === null ? null : `closed in ${formatDays(closeDays)} on average`,
      open > 0 ? `${formatCount(stale)} stale of ${formatCount(open)} open` : "none open",
    ]),
  };
}
