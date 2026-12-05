import type { RepoData } from "../types";
import { type GenreResult, evidence, formatAgo, plural } from "./evidence";
import { daysSince, finalize, interpolate, weighted } from "./signals";

/** Semantic version tag: 1.2.3 or v1.2.3, with an optional prerelease or build suffix. */
export const SEMVER_TAG_RE = /^(?:[\w.-]+[@/-])?v?(\d+)\.(\d+)\.(\d+)(?:[-+][\w.-]+)?$/i;

/** Major number of a semver tag, or null. */
export function tagMajor(tag: string): number | null {
  const m = SEMVER_TAG_RE.exec(tag.trim());
  return m ? Number(m[1]) : null;
}

/**
 * Release discipline: how many tagged releases exist, whether tags follow semantic
 * versioning, and how recently a stable release went out. A repo with no releases or tags
 * scores 10: nothing to install by version.
 */
export function scoreReleaseDiscipline(data: RepoData, nowMs: number): GenreResult {
  const tagNames = data.releases.length > 0 ? data.releases.map((r) => r.tag) : data.tags;
  const total = Math.max(data.releaseCount ?? 0, data.tagCount ?? 0, tagNames.length);
  if (total === 0) return { score: 10, evidence: "No releases or tags" };

  const semver = tagNames.filter((t) => SEMVER_TAG_RE.test(t.trim())).length;
  const semverRatio = tagNames.length === 0 ? 0 : semver / tagNames.length;
  const stable = data.releases.filter((r) => r.prerelease === false && r.publishedAt);
  let latestDays: number | null = null;
  for (const r of stable) {
    const d = daysSince(r.publishedAt, nowMs);
    if (d !== null && (latestDays === null || d < latestDays)) latestDays = d;
  }

  const countScore = interpolate(total, [[0, 0], [1, 30], [5, 60], [20, 85], [50, 100]]);
  const semverScore = interpolate(semverRatio, [[0, 0], [0.5, 50], [0.9, 100]]);
  const cadenceScore = latestDays === null ? null : interpolate(latestDays, [[30, 100], [90, 85], [180, 65], [365, 40], [730, 15], [1095, 0]]);

  return {
    score: finalize(weighted([[countScore, 0.3], [semverScore, 0.3], [cadenceScore, 0.4]], 10)),
    evidence: evidence([
      data.releaseCount && data.releaseCount > 0 ? plural(data.releaseCount, "release") : plural(total, "tag"),
      tagNames.length > 0 ? `${Math.round(semverRatio * 100)}% semver tags` : null,
      latestDays === null ? "no dated stable release" : `latest release ${formatAgo(latestDays)}`,
    ]),
  };
}
