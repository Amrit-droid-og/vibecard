import type { RepoData } from "../types";
import { type GenreResult, evidence, plural } from "./evidence";
import { daysSince, finalize, hasFileIn, majorLag } from "./signals";

/** Neutral starting point: a repo with no security signals either way scores 50. */
export const SECURITY_BASELINE = 50;

/** Workflow steps that scan code, dependencies or secrets. */
const SCANNING_RE =
  /github\/codeql-action|codeql|semgrep|snyk|trivy|osv-scanner|ossf\/scorecard|scorecard-action|gitleaks|trufflehog|detect-secrets|ggshield|secret[-_ ]?scan|bandit|gosec|cargo[- ]audit|cargo[- ]deny|pip-audit|npm audit|pnpm audit|yarn audit|govulncheck|dependency-review-action|anchore|grype|zizmor|step-security\/harden-runner/i;

/** Signals the scorer read, exported so tests and the evidence line can name them. */
export interface SecuritySignals {
  policy: boolean;
  updateBot: boolean;
  scanning: boolean;
  /** True when the manifest declares dependencies, so lockfile and advisory checks apply. */
  hasDependencies: boolean;
  lockfile: boolean;
  /** Days since the lockfile last changed; null when unknown or absent. */
  lockfileAgeDays: number | null;
  /** Dependencies with at least one known advisory at the version their spec resolves to. */
  advisoryDeps: number;
  /** Dependencies whose advisory lookup answered (with or without advisories). */
  advisoryChecked: number;
  /** Dependencies more than one major version behind their latest release. */
  majorsBehind: number;
}

export function securitySignals(data: RepoData, nowMs: number): SecuritySignals {
  const files = data.files;
  const policy =
    data.securityPolicyEnabled === true ||
    hasFileIn(files, ["SECURITY.md", "SECURITY.rst", "SECURITY.txt", "SECURITY"], ["", ".github", "docs"]);
  const updateBot =
    hasFileIn(files, ["dependabot.yml", "dependabot.yaml", "renovate.json", "renovate.json5"], [".github"]) ||
    hasFileIn(files, ["renovate.json", "renovate.json5", ".renovaterc", ".renovaterc.json"], [""]);
  const scanning =
    data.workflows.some((w) => SCANNING_RE.test(w.name) || SCANNING_RE.test(w.content)) ||
    files.some((f) => /^\.github\/codeql\//i.test(f.path));
  const hasDependencies = data.manifest !== null && data.manifest.dependencies.length > 0;
  const releases = [...data.dependencyReleases, ...(data.framework ? [data.framework] : [])];
  const checked = releases.filter((r) => r.advisories !== null);
  return {
    policy,
    updateBot,
    scanning,
    hasDependencies,
    lockfile: data.lockfile !== null,
    lockfileAgeDays: data.lockfile ? daysSince(data.lockfile.lastCommitAt, nowMs) : null,
    advisoryDeps: checked.filter((r) => (r.advisories ?? 0) > 0).length,
    advisoryChecked: checked.length,
    majorsBehind: data.dependencyReleases
      .map((r) => majorLag(r.declaredMajor, r.declaredMinor, r.latestMajor, r.latestMinor))
      .filter((l): l is number => l !== null && l > 1).length,
  };
}

/**
 * Security posture from public signals a standard token can read. Starts at 50 and moves:
 *   security policy (file in root, .github or docs, or GitHub's policy flag)   +15, else -5
 *   dependency update bot (Dependabot or Renovate config)                      +12, else -3 when there are dependencies
 *   code, dependency or secret scanning in a workflow (CodeQL and others)      +10
 *   lockfile committed when dependencies are declared                          +8, +5 more when changed within a year; -10 when missing
 *   known advisories at the resolved dependency versions (deps.dev)            -10 per dependency, at most -30; +5 when checked and clean
 *   dependencies more than one major behind                                    -4 each, at most -12
 * Clamped to 0-100. A repo with no dependencies is judged on policy, bot and scanning only.
 */
export function scoreSecurityPosture(data: RepoData, nowMs: number): GenreResult {
  const s = securitySignals(data, nowMs);
  let score = SECURITY_BASELINE;
  score += s.policy ? 15 : -5;
  if (s.updateBot) score += 12;
  else if (s.hasDependencies) score -= 3;
  if (s.scanning) score += 10;
  if (s.hasDependencies) {
    if (s.lockfile) {
      score += 8;
      if (s.lockfileAgeDays !== null && s.lockfileAgeDays <= 365) score += 5;
    } else {
      score -= 10;
    }
  }
  if (s.advisoryDeps > 0) score -= Math.min(30, s.advisoryDeps * 10);
  else if (s.advisoryChecked > 0) score += 5;
  score -= Math.min(12, s.majorsBehind * 4);

  return {
    score: finalize(score),
    evidence: evidence([
      s.advisoryDeps > 0 ? `${plural(s.advisoryDeps, "dependency", "dependencies")} with known advisories` : null,
      s.policy ? "security policy" : "no security policy",
      s.updateBot ? "update bot" : s.hasDependencies ? "no update bot" : null,
      s.scanning ? "code scanning" : null,
      s.hasDependencies ? (s.lockfile ? "lockfile" : "no lockfile") : null,
      s.advisoryDeps === 0 && s.advisoryChecked > 0 ? "no known advisories" : null,
      s.majorsBehind > 0 ? `${plural(s.majorsBehind, "dependency", "dependencies")} 2+ majors behind` : null,
    ]),
  };
}
