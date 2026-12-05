/**
 * Improvement tips: for each low-scoring genre, the first concrete missing signal and an
 * estimate of the points that fixing it adds. Gains come from each scorer's own weights,
 * so they are estimates of the score change, not promises. Ranked by overall gain.
 */

import { isSourceFile } from "../files";
import { GENRE_INFO, type GenreId } from "../genres";
import type { GenreScore, ImprovementTip, RepoData } from "../types";
import { countTestFiles, hasCi } from "./test-signal";
import { securitySignals } from "./security-posture";
import { isOpenSpec } from "./dependency-hygiene";
import { SEMVER_TAG_RE } from "./release-discipline";
import { hasFileIn } from "./signals";

/** Genres at or above this score get no tip. */
export const TIP_THRESHOLD = 80;
export const MAX_TIPS = 5;

type Candidate = { action: string; gain: number } | null;
type TipRule = (data: RepoData, score: number, nowMs: number) => Candidate;

const has = (data: RepoData, re: RegExp) => data.files.some((f) => re.test(f.path));
const wfText = (data: RepoData) => data.workflows.map((w) => w.content).join("\n");

const RULES: Partial<Record<GenreId, TipRule>> = {
  "security-posture": (d, _s, now) => {
    const s = securitySignals(d, now);
    if (s.advisoryDeps > 0) return { action: `Upgrade the ${s.advisoryDeps === 1 ? "dependency" : `${s.advisoryDeps} dependencies`} with known advisories to a fixed version.`, gain: Math.min(30, s.advisoryDeps * 10) + 5 };
    if (s.policy === false) return { action: "Add a SECURITY.md that says how to report a vulnerability and which versions get fixes.", gain: 20 };
    if (s.updateBot === false) return { action: "Add .github/dependabot.yml (or a Renovate config) so dependency updates arrive as pull requests.", gain: 15 };
    if (s.scanning === false) return { action: "Add a code scanning workflow such as CodeQL that runs on pull requests.", gain: 10 };
    if (s.hasDependencies && s.lockfile === false) return { action: "Commit the lockfile for the package manager you use.", gain: 18 };
    return null;
  },
  "doc-gospel": (d) => {
    const readme = (d.readme ?? "").trim().length;
    if (readme < 1500) return { action: "Expand the README: what the project does, how to install it, a short usage example and where to get help.", gain: 25 };
    if (((d.readme ?? "").match(/^```/gm) ?? []).length < 6) return { action: "Add runnable code examples to the README for the most common tasks.", gain: 12 };
    if (has(d, /^(docs?|documentation|website)\//i) === false) return { action: "Add a docs folder with a getting started guide and a reference page.", gain: 15 };
    if (has(d, /(^|\/)(examples?|samples|demos?)\//i) === false) return { action: "Add an examples folder with one small, working example.", gain: 10 };
    return null;
  },
  "test-signal": (d) => {
    const sources = d.files.filter((f) => isSourceFile(f.path)).length;
    const tests = countTestFiles(d);
    if (tests / Math.max(1, sources) < 0.3) return { action: `Add tests for the least covered modules; there are ${tests} test files for ${sources} source files.`, gain: 25 };
    if (hasCi(d) === false) return { action: "Run the test suite in CI on every push and pull request.", gain: 30 };
    return { action: "Add coverage reporting to CI (for example Codecov, c8 or pytest-cov) and a coverage threshold.", gain: 20 };
  },
  "community-pulse": (d) =>
    d.hasDiscussions ? { action: "Label a few good first issues and answer open questions within a week.", gain: 10 } : { action: "Turn on GitHub Discussions for questions so issues stay focused on bugs.", gain: 15 },
  "abandonment-risk": (d) =>
    d.staleOpenIssueCount > 0
      ? { action: `Triage the ${d.staleOpenIssueCount} open issues with no activity in 180 days: close, label or answer each one.`, gain: 15 }
      : { action: "Ship a maintenance commit or release so the project shows recent activity.", gain: 20 },
  "code-aesthetics": (d) => {
    const text = wfText(d) + d.rootConfigs.map((c) => c.content).join("\n");
    if (/eslint|ruff|flake8|pylint|clippy|golangci|rubocop|biome/i.test(text) === false && has(d, /(^|\/)(\.eslintrc|eslint\.config|ruff\.toml|\.flake8|\.golangci|\.rubocop|biome\.json)/i) === false)
      return { action: "Add a linter config (ESLint, Ruff, Clippy or golangci-lint) and run it in CI.", gain: 30 };
    return { action: "Add a formatter config (Prettier, Black, rustfmt or gofmt) and check formatting in CI.", gain: 25 };
  },
  "tooling-currency": (d) =>
    d.framework && d.framework.latestMajor !== null && d.framework.declaredMajor !== null && d.framework.latestMajor > d.framework.declaredMajor
      ? { action: `Upgrade ${d.framework.name} from major ${d.framework.declaredMajor} to ${d.framework.latestMajor}.`, gain: 25 }
      : d.manifest
        ? { action: "Update dependencies pinned to releases older than a year.", gain: 20 }
        : null,
  maintainability: () => ({ action: "Split the largest source files and long functions into smaller units, and resolve old TODO comments.", gain: 15 }),
  "pattern-originality": (d) =>
    has(d, /^(\.github\/)?(CODEOWNERS)$/) || d.readme === null
      ? { action: "Replace template boilerplate (default README text, sample files) with project-specific content.", gain: 15 }
      : { action: "Remove scaffold files the project does not use.", gain: 10 },
  "dependency-hygiene": (d) => {
    const m = d.manifest;
    if (m === null) return null;
    if (d.lockfile === null) return { action: "Commit a lockfile so installs resolve to the same versions everywhere.", gain: 35 };
    const open = m.dependencies.filter((x) => isOpenSpec(x.declared, m.ecosystem)).map((x) => x.name);
    if (open.length > 0) return { action: `Replace open-ended version specs with bounded ranges for ${open.slice(0, 3).join(", ")}${open.length > 3 ? " and others" : ""}.`, gain: 20 };
    return { action: "Move build and test tools into dev dependencies and drop unused runtime dependencies.", gain: 10 };
  },
  "release-discipline": (d) => {
    const tags = d.releases.length > 0 ? d.releases.map((r) => r.tag) : d.tags;
    if (tags.length === 0) return { action: "Tag a first release with a semantic version (v1.0.0 or v0.1.0) and publish it on GitHub Releases.", gain: 45 };
    if (tags.filter((t) => SEMVER_TAG_RE.test(t)).length / tags.length < 0.9) return { action: "Use semantic version tags (vMAJOR.MINOR.PATCH) for every release.", gain: 20 };
    return { action: "Publish releases on a regular cadence, at least every few months while the project is active.", gain: 20 };
  },
  "ci-rigor": (d) => {
    const t = wfText(d);
    if (d.workflows.length === 0) return { action: "Add a GitHub Actions workflow that installs, lints, builds and tests on every pull request.", gain: 60 };
    if (/pull_request/.test(t) === false) return { action: "Run the CI workflow on pull_request so changes are checked before merge.", gain: 15 };
    if (/\btest\b|pytest|cargo test|go test/i.test(t) === false) return { action: "Add a test step to the CI workflow.", gain: 30 };
    if (/matrix\s*:/.test(t) === false) return { action: "Test across the supported runtime versions or platforms with a CI matrix.", gain: 10 };
    return { action: "Add a lint or type check step to the CI workflow.", gain: 20 };
  },
  "issue-responsiveness": (d) =>
    d.staleOpenIssueCount > 0
      ? { action: `Close or answer the ${d.staleOpenIssueCount} issues with no update in 180 days, and add a triage label workflow.`, gain: 20 }
      : { action: "Respond to new issues within a few days, even if only to label and acknowledge them.", gain: 15 },
  "contributor-diversity": () => ({ action: "Label good first issues and review outside pull requests promptly so more people share the work.", gain: 15 }),
  "api-stability": (d) => {
    if (d.files.some((f) => /^(docs\/)?(CHANGELOG|CHANGES|HISTORY)(\.[a-z]+)?$/i.test(f.path)) === false)
      return { action: "Keep a CHANGELOG.md that lists breaking changes, new features and fixes per version.", gain: 30 };
    return { action: "Mark APIs as deprecated for a release before removing them, and add a migration guide for each major version.", gain: 15 };
  },
  "onboarding-clarity": (d) => {
    if (hasFileIn(d.files, ["CONTRIBUTING.md", "CONTRIBUTING.rst", "CONTRIBUTING"], ["", ".github", "docs"]) === false)
      return { action: "Add a CONTRIBUTING.md with setup steps, how to run tests and how to submit a pull request.", gain: 30 };
    if (has(d, /^\.github\/ISSUE_TEMPLATE/i) === false) return { action: "Add issue templates for bug reports and feature requests under .github/ISSUE_TEMPLATE.", gain: 20 };
    if (has(d, /pull_request_template/i) === false) return { action: "Add a pull request template with a short checklist.", gain: 15 };
    return { action: "Add an Install or Getting started section to the README.", gain: 25 };
  },
  "license-clarity": (d) =>
    d.license === null || /^(NOASSERTION|other)$/i.test(d.license)
      ? { action: "Add a LICENSE file with a standard SPDX license (MIT, Apache-2.0, BSD-3-Clause, GPL-3.0 or similar).", gain: 70 }
      : { action: "Declare the license in the package manifest and add SPDX headers to source files.", gain: 15 },
  "heat": () => null,
  "hype-cycle": () => null,
};

/**
 * Ranked tips for the genres below TIP_THRESHOLD. averagedCount is the number of genres in
 * the overall mean (19 or 31), used to turn a genre gain into an overall gain. Extra
 * candidates (deep genres) can be passed in with their own action text.
 */
export function improvementTips(
  data: RepoData | null,
  genres: GenreScore[],
  nowMs: number,
  averagedCount: number,
  extra: Partial<Record<GenreId, string>> = {},
  notScored: GenreId[] = [],
): ImprovementTip[] {
  const tips: ImprovementTip[] = [];
  for (const g of genres) {
    if (g.id === "chaos-factor" || g.score >= TIP_THRESHOLD || notScored.includes(g.id)) continue;
    let candidate: Candidate = null;
    const rule = RULES[g.id];
    if (rule && data) candidate = rule(data, g.score, nowMs);
    if (candidate === null && extra[g.id]) candidate = { action: extra[g.id] as string, gain: Math.round((TIP_THRESHOLD - g.score) * 0.6) };
    if (candidate === null) continue;
    const gain = Math.max(1, Math.min(100 - g.score, Math.round(candidate.gain)));
    tips.push({
      genre: g.id,
      label: GENRE_INFO[g.id].label,
      score: g.score,
      gain,
      overallGain: Math.round((gain / Math.max(1, averagedCount)) * 10) / 10,
      action: candidate.action,
    });
  }
  return tips.sort((a, b) => b.gain - a.gain || a.score - b.score).slice(0, MAX_TIPS);
}
