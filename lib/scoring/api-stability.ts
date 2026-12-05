import { basename } from "../files";
import type { RepoData } from "../types";
import { type GenreResult, evidence } from "./evidence";
import { boolScore, daysSince, finalize, interpolate, weighted } from "./signals";
import { tagMajor } from "./release-discipline";

/** Root or docs files that record what changed between versions. Uppercase on purpose: these are file names. */
const HISTORY_FILE_RE = /^(CHANGELOG|CHANGES|HISTORY|NEWS|RELEASES)(\.[a-z]+)?$/i;
const MIGRATION_RE = /(^|\/)(MIGRAT|UPGRAD)[^/]*\.(md|rst|txt|mdx)$|(^|\/)(migrations?-guide|upgrade-guide|upgrading)(\/|\.|$)/i;
const DEPRECATION_RE = /@deprecated|DeprecationWarning|#\[deprecated|\bDeprecated:|deprecate\(|\.deprecated\b/;

/**
 * API stability: how often a new major version ships (majors released in the last two
 * years, from semver tags), whether a CHANGELOG or migration guide exists, and whether the
 * code marks deprecations before removing things. Pre 1.0 projects score 60 on cadence.
 */
export function scoreApiStability(data: RepoData, nowMs: number): GenreResult {
  const history = data.files.some((f) => {
    const depth = f.path.split("/").length;
    return depth <= 2 && HISTORY_FILE_RE.test(basename(f.path));
  });
  const migration = data.files.some((f) => MIGRATION_RE.test(f.path));
  const deprecation = data.sourceSamples.some((s) => DEPRECATION_RE.test(s.content)) || DEPRECATION_RE.test(data.readme ?? "");

  const dated = data.releases.filter((r) => r.prerelease === false && tagMajor(r.tag) !== null);
  const majors = (data.releases.length > 0 ? data.releases.map((r) => r.tag) : data.tags).map(tagMajor).filter((m): m is number => m !== null);
  let cadenceScore: number | null = null;
  let cadenceText: string | null = null;
  if (majors.length > 0) {
    const current = Math.max(...majors);
    if (current === 0) {
      cadenceScore = 60;
      cadenceText = "pre 1.0";
    } else {
      const recent = new Set(dated.filter((r) => (daysSince(r.publishedAt, nowMs) ?? 9999) <= 730).map((r) => tagMajor(r.tag)));
      const n = recent.size;
      cadenceScore = interpolate(n, [[1, 100], [2, 75], [3, 50], [4, 25]]);
      cadenceText = n <= 1 ? `on major ${current}, no new major in 2 years` : `${n} majors in 2 years`;
    }
  }

  return {
    score: finalize(weighted([[cadenceScore, 0.4], [boolScore(history), 0.3], [boolScore(migration), 0.15], [boolScore(deprecation), 0.15]], 0)),
    evidence: evidence([
      cadenceText ?? "No version tags",
      history ? "CHANGELOG" : "no CHANGELOG",
      migration ? "migration guide" : null,
      deprecation ? "deprecation markers" : null,
    ]),
  };
}
