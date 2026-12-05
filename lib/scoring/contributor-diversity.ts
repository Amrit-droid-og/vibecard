import type { RepoData } from "../types";
import { type GenreResult, evidence, plural } from "./evidence";
import { isBot } from "./community-pulse";
import { finalize, interpolate, weighted } from "./signals";

/** Associations GitHub gives to people outside the maintainer team. */
const OUTSIDE = new Set(["CONTRIBUTOR", "FIRST_TIME_CONTRIBUTOR", "FIRST_TIMER", "NONE"]);

/** Fewest authors whose commits make up at least half of the sample. */
export function busFactor(authors: string[]): number {
  if (authors.length === 0) return 0;
  const counts = new Map<string, number>();
  for (const a of authors) counts.set(a, (counts.get(a) ?? 0) + 1);
  const sorted = [...counts.values()].sort((a, b) => b - a);
  let sum = 0;
  for (let i = 0; i < sorted.length; i++) {
    sum += sorted[i];
    if (sum * 2 >= authors.length) return i + 1;
  }
  return sorted.length;
}

/**
 * Contributor diversity over the last 30 commits (bots excluded) and the last 30 merged
 * pull requests: bus factor, the top author's share, and the share of merged PRs from
 * people outside the maintainer team.
 */
export function scoreContributorDiversity(data: RepoData): GenreResult {
  const authors = data.commits.map((c) => c.author).filter((a) => a !== "unknown" && isBot(a) === false);
  if (authors.length === 0) return { score: 0, evidence: "No human commits in the sample" };
  const bus = busFactor(authors);
  const counts = new Map<string, number>();
  for (const a of authors) counts.set(a, (counts.get(a) ?? 0) + 1);
  const topShare = Math.max(...counts.values()) / authors.length;
  const prs = data.mergedPrs.filter((p) => p.authorAssociation !== null);
  const outside = prs.filter((p) => OUTSIDE.has(p.authorAssociation ?? "")).length;
  const outsideShare = prs.length === 0 ? null : outside / prs.length;

  const busScore = interpolate(bus, [[1, 20], [2, 55], [3, 75], [5, 100]]);
  const shareScore = interpolate(topShare, [[0.3, 100], [0.5, 65], [0.8, 25], [1, 0]]);
  const outsideScore = outsideShare === null ? null : interpolate(outsideShare, [[0, 10], [0.1, 50], [0.3, 85], [0.5, 100]]);

  return {
    score: finalize(weighted([[busScore, 0.35], [shareScore, 0.3], [outsideScore, 0.35]], 0)),
    evidence: evidence([
      `Bus factor ${bus}`,
      `top author ${Math.round(topShare * 100)}% of commits`,
      outsideShare === null ? null : `${outside} of ${plural(prs.length, "merged PR")} from outside`,
    ]),
  };
}
