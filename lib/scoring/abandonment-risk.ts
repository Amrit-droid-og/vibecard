import { type GenreResult, evidence, formatAgo, formatCount, plural } from "./evidence";
import type { RepoData } from "../types";
import { daysSince, finalize, interpolate, mean, repoAgeDays, weighted } from "./signals";

/**
 * Abandonment risk, inverted so 100 means no risk: days since the last commit on the
 * default branch, the share of open issues untouched for 180 days, and how long ago each
 * top dependency last published any release upstream. Archived repos are capped at 10.
 */
export function scoreAbandonmentRisk(data: RepoData, nowMs: number): GenreResult {
  let latestCommit: string | null = null;
  for (const c of data.commits) if (latestCommit === null || c.date > latestCommit) latestCommit = c.date;
  const commitDays = daysSince(latestCommit, nowMs);
  let commitScore: number;
  if (commitDays === null) {
    // No commits: a brand-new empty repo is undecided, an old empty repo is abandoned.
    commitScore = repoAgeDays(data, nowMs) < 30 ? 60 : 0;
  } else {
    commitScore = interpolate(commitDays, [[30, 100], [90, 85], [180, 65], [365, 35], [730, 10], [1095, 0]]);
  }

  let staleScore: number | null;
  if (data.openIssueCount > 0) {
    const ratio = Math.min(1, data.staleOpenIssueCount / data.openIssueCount);
    staleScore = 100 * (1 - ratio);
  } else {
    staleScore = data.closedIssueCount > 0 ? 100 : null;
  }

  const publishDays = data.dependencyReleases
    .map((r) => daysSince(r.lastPublishedAt, nowMs))
    .filter((d): d is number => d !== null);
  const depScore = mean(publishDays.map((d) => interpolate(d, [[180, 100], [365, 80], [730, 50], [1460, 15], [2190, 0]])));

  const score = weighted([[commitScore, 0.5], [staleScore, 0.25], [depScore, 0.25]], 0);
  const stale = Math.min(data.staleOpenIssueCount, data.openIssueCount);
  return {
    score: finalize(data.isArchived ? Math.min(10, score) : score),
    evidence: evidence([
      data.isArchived ? "Archived" : null,
      commitDays === null ? "no commits yet" : `last commit ${formatAgo(commitDays)}`,
      data.openIssueCount > 0 ? `${formatCount(stale)} of ${plural(data.openIssueCount, "open issue")} stale` : "no open issues",
    ]),
  };
}
