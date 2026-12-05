import { type GenreResult, evidence, plural } from "./evidence";
import { basename, extensionOf, isVendored } from "../files";
import type { RepoData } from "../types";
import { finalize, hasDirSegment, interpolate, weighted } from "./signals";
import { countTestFiles, hasCi } from "./test-signal";

const BINARY_EXTENSIONS = new Set([
  "zip", "tar", "gz", "tgz", "7z", "rar", "jar", "war", "exe", "dll", "so", "dylib", "bin", "iso",
  "dmg", "mp4", "mov", "avi", "mkv", "psd", "sqlite", "db", "pkl", "h5", "onnx", "pt",
]);

const JUNK_BASENAMES = new Set([".ds_store", "thumbs.db", ".env", "desktop.ini", "npm-debug.log", "yarn-error.log"]);

/** Files that should not be in version control: big binaries, OS junk, env files, committed dependencies. */
export function countOutlierFiles(data: RepoData): number {
  let count = 0;
  for (const f of data.files) {
    const base = basename(f.path).toLowerCase();
    const bigBinary = BINARY_EXTENSIONS.has(extensionOf(f.path)) && f.size > 1_000_000;
    const huge = f.size > 5_000_000;
    const junk = JUNK_BASENAMES.has(base) || base.endsWith(".pyc");
    const committedDeps = f.path.startsWith("node_modules/") || f.path.includes("/node_modules/");
    if (bigBinary || huge || junk || committedDeps) count++;
  }
  return count;
}

/** Contradictions between what the repo claims and what it contains. Each one adds 25. */
export function contradictionFlags(data: RepoData): string[] {
  const readme = data.readme ?? "";
  const flags: string[] = [];
  const badgeUrls = [...readme.matchAll(/(?:\]\(|src=["'])([^)"']+)/g)].map((m) => m[1].toLowerCase());
  const hasBadge = (re: RegExp) => badgeUrls.some((u) => re.test(u));

  if (hasBadge(/codecov|coveralls|coverage/) && countTestFiles(data) === 0) flags.push("coverage badge without tests");
  if (hasBadge(/actions\/workflows|travis-ci|circleci\.com|badge\.svg\?branch/) && hasCi(data) === false) flags.push("CI badge without CI");
  const ownFiles = data.files.filter((f) => isVendored(f.path) === false).length;
  const large = ownFiles >= 500 || data.diskUsageKb >= 50_000;
  const hasDocsDir = hasDirSegment(data.files, ["docs", "doc", "documentation", "website"], true);
  if (large && readme.trim().length < 500 && hasDocsDir === false) flags.push("large repo without docs");
  const hasLicenseFile = data.files.some((f) => f.path.includes("/") === false && /^(license|licence|copying)/i.test(f.path));
  if (hasBadge(/shields\.io\/(github\/)?license|badge\/license/) && data.license === null && hasLicenseFile === false) {
    flags.push("license badge without license");
  }
  return flags;
}

/**
 * Chaos factor, reported as-is (higher means more chaotic) and excluded from the overall
 * mean: language sprawl, contradictory signals, and outlier files.
 */
export function scoreChaosFactor(data: RepoData): GenreResult {
  const totalBytes = data.languages.reduce((a, l) => a + l.bytes, 0);
  const significant = totalBytes === 0 ? 0 : data.languages.filter((l) => l.bytes / totalBytes >= 0.05).length;
  const sprawlScore = interpolate(significant, [[1, 0], [2, 15], [3, 35], [5, 70], [7, 100]]);

  const flags = contradictionFlags(data);
  const contradictionScore = Math.min(100, flags.length * 25);
  const outliers = countOutlierFiles(data);
  const outlierScore = interpolate(outliers, [[0, 0], [1, 30], [3, 60], [6, 100]]);

  return {
    score: finalize(weighted([[sprawlScore, 0.35], [contradictionScore, 0.4], [outlierScore, 0.25]], 0)),
    evidence: evidence([
      `${plural(significant, "language")} over 5 percent`,
      flags.length === 0 ? "no contradictions" : flags[0],
      outliers === 0 ? "no stray files" : plural(outliers, "stray file"),
    ]),
  };
}
