/**
 * Dashboard data: everything the analysis page charts, derived from the RepoData that the
 * standard pass already fetched. Pure and deterministic; no extra GitHub calls. Labels are
 * user-visible copy and follow the card rules.
 */

import { extensionOf, isSourceFile, isTestFile, isVendored } from "./files";
import { authoredCommits } from "./scoring/origin";
import { isBot } from "./scoring/community-pulse";
import { DAY_MS, hasFileIn, median, repoAgeDays } from "./scoring/signals";
import type { RepoData } from "./types";

export interface Share {
  name: string;
  value: number;
}

export interface DayActivity {
  /** YYYY-MM-DD, UTC. */
  day: string;
  commits: number;
  additions: number;
  deletions: number;
}

export interface CommitBar {
  day: string;
  subject: string;
  author: string;
  additions: number;
  deletions: number;
}

export interface DependencyRow {
  name: string;
  declared: string;
  latest: string | null;
  /** Major versions behind the latest stable release; null when unknown. */
  majorsBehind: number | null;
  advisories: number | null;
  /** Days since the newest release of the package; null when unknown. */
  lastReleaseDays: number | null;
}

export interface HealthFile {
  label: string;
  present: boolean;
}

export interface DashboardData {
  repo: string;
  stats: {
    stars: number;
    forks: number;
    ageDays: number;
    commits30: number;
    contributors30: number;
    openIssues: number;
    closedIssues: number;
    staleIssues: number;
    meanIssueCloseDays: number | null;
    openPrs: number | null;
    mergedPrs: number | null;
    closedUnmergedPrs: number | null;
    meanPrMergeHours: number | null;
    meanReviews: number | null;
    outsidePrShare: number | null;
    releases: number | null;
    tags: number | null;
    medianReleaseGapDays: number | null;
    files: number;
    sourceFiles: number;
    testFiles: number;
    sizeKb: number;
    workflows: number;
    license: string | null;
    primaryLanguage: string | null;
  };
  languages: Share[];
  activity: DayActivity[];
  commitBars: CommitBar[];
  authors: Share[];
  releases: { tag: string; day: string; prerelease: boolean }[];
  directories: Share[];
  extensions: Share[];
  dependencies: DependencyRow[];
  health: HealthFile[];
  /** True when commit sizes and PR reviews are missing because the REST fallback ran. */
  partial: boolean;
}

/** Top n by value, the rest folded into "Other" so no chart carries more than n+1 series. */
export function topWithOther(items: Share[], n: number): Share[] {
  const sorted = [...items].filter((i) => i.value > 0).sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
  if (sorted.length <= n + 1) return sorted;
  const other = sorted.slice(n).reduce((a, b) => a + b.value, 0);
  return [...sorted.slice(0, n), { name: "Other", value: other }];
}

function tally(keys: string[]): Share[] {
  const m = new Map<string, number>();
  for (const k of keys) m.set(k, (m.get(k) ?? 0) + 1);
  return [...m.entries()].map(([name, value]) => ({ name, value }));
}

const day = (iso: string | null): string | null => (iso && iso.length >= 10 && Number.isFinite(Date.parse(iso)) ? iso.slice(0, 10) : null);

export function buildDashboard(data: RepoData, nowMs: number): DashboardData {
  const files = data.files.filter((f) => isVendored(f.path) === false);
  const commits = data.commits.filter((c) => day(c.date) !== null);
  const humans = commits.filter((c) => isBot(c.author) === false && c.author !== "unknown");

  const byDay = new Map<string, DayActivity>();
  for (const c of commits) {
    const d = day(c.date) as string;
    const a = byDay.get(d) ?? { day: d, commits: 0, additions: 0, deletions: 0 };
    a.commits++;
    a.additions += c.additions ?? 0;
    a.deletions += c.deletions ?? 0;
    byDay.set(d, a);
  }

  const releaseDays = data.releases.map((r) => day(r.publishedAt)).filter((d): d is string => d !== null);
  const gaps: number[] = [];
  for (let i = 1; i < releaseDays.length; i++) gaps.push(Math.abs(Date.parse(releaseDays[i - 1]) - Date.parse(releaseDays[i])) / DAY_MS);

  const reviewed = data.mergedPrs.filter((p) => p.reviews !== null);
  const known = data.mergedPrs.filter((p) => p.authorAssociation !== null);
  const outside = known.filter((p) => ["CONTRIBUTOR", "FIRST_TIME_CONTRIBUTOR", "FIRST_TIMER", "NONE"].includes(p.authorAssociation as string));

  const deps = [...(data.framework ? [data.framework] : []), ...data.dependencyReleases];
  const totalBytes = data.languages.reduce((a, l) => a + l.bytes, 0);

  const dirKey = (p: string) => (p.includes("/") ? p.slice(0, p.indexOf("/")) + "/" : "(root)");

  return {
    repo: data.fullName,
    stats: {
      stars: data.stars,
      forks: data.forks,
      ageDays: Math.round(repoAgeDays(data, nowMs)),
      commits30: data.commitsLast30Days,
      contributors30: new Set(humans.filter((c) => nowMs - Date.parse(c.date) <= 30 * DAY_MS).map((c) => c.author)).size,
      openIssues: data.openIssueCount,
      closedIssues: data.closedIssueCount,
      staleIssues: data.staleOpenIssueCount,
      meanIssueCloseDays: data.meanIssueCloseDays === null ? null : Math.round(data.meanIssueCloseDays * 10) / 10,
      openPrs: data.openPrCount,
      mergedPrs: data.mergedPrCount,
      closedUnmergedPrs: data.closedUnmergedPrCount,
      meanPrMergeHours: data.meanPrMergeHours === null ? null : Math.round(data.meanPrMergeHours),
      meanReviews: reviewed.length === 0 ? null : Math.round((reviewed.reduce((a, p) => a + (p.reviews ?? 0), 0) / reviewed.length) * 10) / 10,
      outsidePrShare: known.length === 0 ? null : Math.round((outside.length / known.length) * 100),
      releases: data.releaseCount,
      tags: data.tagCount,
      medianReleaseGapDays: gaps.length === 0 ? null : Math.round(median(gaps) ?? 0),
      files: files.length,
      sourceFiles: files.filter((f) => isSourceFile(f.path)).length,
      testFiles: files.filter((f) => isTestFile(f.path)).length,
      sizeKb: data.diskUsageKb,
      workflows: data.workflows.length,
      license: data.license,
      primaryLanguage: data.primaryLanguage,
    },
    languages: totalBytes === 0 ? [] : topWithOther(data.languages.map((l) => ({ name: l.name, value: Math.round((l.bytes / totalBytes) * 1000) / 10 })), 5),
    activity: [...byDay.values()].sort((a, b) => a.day.localeCompare(b.day)),
    commitBars: authoredCommits(commits)
      .filter((c) => c.additions !== null && c.deletions !== null)
      .map((c) => ({ day: day(c.date) as string, subject: c.message.split("\n")[0].slice(0, 80), author: c.author, additions: c.additions ?? 0, deletions: c.deletions ?? 0 }))
      .reverse(),
    authors: topWithOther(tally(humans.map((c) => c.author)), 6),
    releases: data.releases
      .map((r) => ({ tag: r.tag, day: day(r.publishedAt), prerelease: r.prerelease }))
      .filter((r): r is { tag: string; day: string; prerelease: boolean } => r.day !== null)
      .reverse(),
    directories: topWithOther(tally(files.map((f) => dirKey(f.path))), 8),
    extensions: topWithOther(tally(files.map((f) => extensionOf(f.path) || "(none)")), 8),
    dependencies: deps.map((d) => ({
      name: d.name,
      declared: d.declared,
      latest: d.latest,
      majorsBehind: d.declaredMajor !== null && d.latestMajor !== null ? Math.max(0, d.latestMajor - d.declaredMajor) : null,
      advisories: d.advisories,
      lastReleaseDays: d.lastPublishedAt ? Math.max(0, Math.round((nowMs - Date.parse(d.lastPublishedAt)) / DAY_MS)) : null,
    })),
    health: [
      { label: "README", present: data.readme !== null && data.readme.trim().length > 0 },
      { label: "License", present: data.license !== null || files.some((f) => /^(LICENSE|COPYING)/i.test(f.path)) },
      { label: "Contributing guide", present: hasFileIn(files, ["CONTRIBUTING.md", "CONTRIBUTING.rst", "CONTRIBUTING"], ["", ".github", "docs"]) },
      { label: "Code of conduct", present: hasFileIn(files, ["CODE_OF_CONDUCT.md", "CODE_OF_CONDUCT"], ["", ".github", "docs"]) },
      { label: "Security policy", present: data.securityPolicyEnabled === true || hasFileIn(files, ["SECURITY.md"], ["", ".github", "docs"]) },
      { label: "Issue templates", present: files.some((f) => /^\.github\/ISSUE_TEMPLATE/i.test(f.path)) },
      { label: "PR template", present: files.some((f) => /pull_request_template/i.test(f.path)) },
      { label: "Release history file", present: files.some((f) => /^(CHANGELOG|CHANGES|HISTORY|NEWS)(\.\w+)?$/i.test(f.path)) },
      { label: "CI workflows", present: data.workflows.length > 0 },
      { label: "Lockfile", present: data.lockfile !== null },
      { label: "Dependency update bot", present: files.some((f) => /^\.github\/(dependabot\.ya?ml)$|renovate\.json5?$|^\.renovaterc/i.test(f.path)) },
    ],
    partial: data.source !== "graphql",
  };
}
