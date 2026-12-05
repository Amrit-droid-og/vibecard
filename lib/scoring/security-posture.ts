import type { RepoData } from "../types";
import { boolScore, daysSince, finalize, hasFileIn, interpolate, majorLag, weighted } from "./signals";

const SECRET_SCAN_RE = /gitleaks|trufflehog|detect-secrets|ggshield|secret[-_ ]?scan/i;

/**
 * Security posture: lockfile age, count of top dependencies more than one major version
 * behind, and presence of SECURITY.md, a dependabot (or renovate) config and a
 * secret-scanning workflow.
 */
export function scoreSecurityPosture(data: RepoData, nowMs: number): number {
  const files = data.files;

  let lockScore: number | null;
  if (data.lockfile === null) {
    // No dependencies declared means nothing to lock; a manifest without a lockfile is a gap.
    lockScore = data.manifest === null || data.manifest.dependencies.length === 0 ? null : 20;
  } else {
    const days = daysSince(data.lockfile.lastCommitAt, nowMs);
    lockScore = days === null ? 50 : interpolate(days, [[30, 100], [90, 80], [180, 60], [365, 35], [730, 10]]);
  }

  const lags = data.dependencyReleases
    .map((r) => majorLag(r.declaredMajor, r.declaredMinor, r.latestMajor, r.latestMinor))
    .filter((l): l is number => l !== null);
  const behind = lags.filter((l) => l > 1).length;
  const majorScore = lags.length === 0 ? null : interpolate(behind, [[0, 100], [1, 75], [3, 40], [6, 0]]);

  const hasSecurityPolicy = hasFileIn(files, ["SECURITY.md", "SECURITY.rst", "SECURITY.txt", "SECURITY"], ["", ".github", "docs"]);
  const hasUpdateBot =
    hasFileIn(files, ["dependabot.yml", "dependabot.yaml", "renovate.json", "renovate.json5"], [".github"]) ||
    hasFileIn(files, ["renovate.json", "renovate.json5", ".renovaterc", ".renovaterc.json"], [""]);
  const hasSecretScan = data.workflows.some((w) => SECRET_SCAN_RE.test(w.name) || SECRET_SCAN_RE.test(w.content));

  return finalize(
    weighted(
      [
        [lockScore, 0.25],
        [majorScore, 0.2],
        [boolScore(hasSecurityPolicy), 0.2],
        [boolScore(hasUpdateBot), 0.2],
        [boolScore(hasSecretScan), 0.15],
      ],
      0,
    ),
  );
}
