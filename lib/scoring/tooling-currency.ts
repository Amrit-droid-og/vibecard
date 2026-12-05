import { type GenreResult, evidence, formatDays, plural } from "./evidence";
import type { RepoData } from "../types";
import { daysSince, finalize, interpolate, majorLag, mean, weighted } from "./signals";

/** Neutral score when the repo has no dependency manifest the scorer can read. */
export const TOOLING_UNKNOWN = 50;

/**
 * Tooling currency: how old the releases are that the top dependencies' declared specs
 * resolve to, and how many major versions the primary framework trails its latest release.
 */
export function scoreToolingCurrency(data: RepoData, nowMs: number): GenreResult {
  const ages = data.dependencyReleases
    .map((r) => daysSince(r.declaredPublishedAt, nowMs))
    .filter((d): d is number => d !== null);
  const pinnedScore = mean(ages.map((d) => interpolate(d, [[90, 100], [365, 70], [730, 40], [1460, 10], [2190, 0]])));

  const fw = data.framework;
  const lag = fw ? majorLag(fw.declaredMajor, fw.declaredMinor, fw.latestMajor, fw.latestMinor) : null;
  const frameworkScore = lag === null ? null : interpolate(lag, [[0, 100], [1, 60], [2, 25], [3, 0]]);

  const avgAge = mean(ages);
  return {
    score: finalize(weighted([[pinnedScore, 0.6], [frameworkScore, 0.4]], TOOLING_UNKNOWN)),
    evidence:
      avgAge === null && lag === null
        ? data.manifest === null
          ? "No dependency manifest found"
          : "No registry data for the dependencies"
        : evidence([
            avgAge === null ? null : `dependencies resolve to releases ${formatDays(avgAge)} old`,
            fw && lag !== null ? (lag === 0 ? `${fw.name} on its latest major` : `${fw.name} ${plural(lag, "major")} behind`) : null,
          ]),
  };
}
