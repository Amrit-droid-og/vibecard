import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ActivityChart,
  BarList,
  ChartCard,
  CommitSizeChart,
  HealthItem,
  OriginBreakdownChart,
  ReleaseTimeline,
  SegmentedBar,
  StatTile,
  TableView,
} from "@/components/charts";
import { JsonLd } from "@/components/JsonLd";
import { AnalysisNotes } from "@/components/AnalysisNotes";
import { TipsPanel } from "@/components/ReportPanels";
import { loadRepoAnalysis, publicResult } from "@/lib/card-data";
import { cardVersion } from "@/lib/card-hash";
import { type DashboardData, buildDashboard } from "@/lib/dashboard";
import { NotFoundError, toUserError } from "@/lib/errors";
import { PILLARS, pillarScores } from "@/lib/genres";
import { parseRepoInput } from "@/lib/github";
import { cardImageUrl } from "@/lib/permalink";
import { formatCount } from "@/lib/scoring/evidence";
import { originStrength } from "@/lib/scoring/origin";
import { ORIGIN_STYLE, scoreColor } from "@/lib/score-color";
import { analysisPath, comparePath, permalinkPath } from "@/lib/share";
import { breadcrumbLd, repoAnalysisLd } from "@/lib/seo";
import { pageCallerIp } from "@/lib/request-ip";
import { siteUrl } from "@/lib/site";
import type { ScoreResult } from "@/lib/types";

export const dynamic = "force-dynamic";

interface Params {
  owner: string;
  repo: string;
}

function slug(params: Params): Params | null {
  try {
    const { owner, repo } = parseRepoInput(`${decodeURIComponent(params.owner)}/${decodeURIComponent(params.repo)}`);
    return { owner, repo };
  } catch {
    return null;
  }
}

type Loaded = { kind: "ok"; result: ScoreResult; dash: DashboardData | null; version: string | null } | { kind: "missing" } | { kind: "error"; message: string };

async function load(s: Params): Promise<Loaded> {
  try {
    const { card, data } = await loadRepoAnalysis(`${s.owner}/${s.repo}`, { ip: await pageCallerIp() });
    const result = publicResult(card);
    return { kind: "ok", result, dash: data ? buildDashboard(data, Date.parse(result.asOf)) : null, version: cardVersion(card) };
  } catch (err) {
    if (err instanceof NotFoundError) return { kind: "missing" };
    return { kind: "error", message: toUserError(err).message };
  }
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const s = slug(await params);
  if (s === null) return { title: "Repo not found - VibeCard" };
  const loaded = await load(s);
  if (loaded.kind === "missing") return { title: "Repo not found - VibeCard" };
  const r = loaded.kind === "ok" ? loaded.result : null;
  const name = r ? r.fullName : `${s.owner}/${s.repo}`;
  const title = `${name} repository analysis - VibeCard`;
  const description = r
    ? `Analysis of ${name}: ${r.overall}/100 across 20 genres, ${r.origin?.label ?? "origin unknown"}. Commit activity, contributors, languages, releases, dependencies and repository health.`
    : `Analysis of ${name}: commit activity, contributors, languages, releases, dependencies and repository health.`;
  const url = new URL(analysisPath(s.owner, s.repo), siteUrl()).toString();
  const image = cardImageUrl(r?.owner ?? s.owner, r?.repo ?? s.repo, loaded.kind === "ok" ? loaded.version : null);
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type: "article", siteName: "VibeCard", images: [{ url: image, width: 1200, height: 1200, type: "image/png" }] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

const days = (n: number | null) => (n === null ? "n/a" : n < 1 ? "under a day" : `${formatCount(Math.round(n))} days`);
const hours = (n: number | null) => (n === null ? "n/a" : n < 48 ? `${n} hours` : `${Math.round(n / 24)} days`);

export default async function AnalysisPage({ params }: { params: Promise<Params> }) {
  const s = slug(await params);
  if (s === null) notFound();
  const loaded = await load(s);
  if (loaded.kind === "missing") notFound();
  if (loaded.kind === "error") {
    return (
      <main className="mx-auto w-full max-w-6xl px-5 pt-10 pb-20">
        <h1 className="text-2xl font-semibold text-white">
          {s.owner}/{s.repo}
        </h1>
        <p className="mt-4 text-sm text-red-400">{loaded.message}</p>
      </main>
    );
  }
  const r = loaded.result;
  const d = loaded.dash;
  const pillars = pillarScores(r.genres);
  const url = new URL(analysisPath(r.owner, r.repo), siteUrl()).toString();

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-5 pt-6 pb-20 sm:pt-10">
      <JsonLd data={[repoAnalysisLd(r, url), breadcrumbLd([["VibeCard", "/"], [r.fullName, permalinkPath(r.owner, r.repo)], ["Analysis", analysisPath(r.owner, r.repo)]])]} />
      <nav aria-label="Breadcrumb" className="text-xs text-zinc-400">
        <Link href="/" prefetch={false} className="hover:text-zinc-300">VibeCard</Link>
        <span className="px-1.5">/</span>
        <Link href={permalinkPath(r.owner, r.repo)} prefetch={false} className="hover:text-zinc-300">{r.fullName}</Link>
        <span className="px-1.5">/</span>
        <span className="text-zinc-400">Analysis</span>
      </nav>

      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 flex-col gap-2">
          <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">{r.fullName} repository analysis</h1>
          <p className="text-sm text-zinc-400">
            {r.archetype}. {r.verdict} Scored {r.asOf.slice(0, 10)}, standard pass.
          </p>
          <div className="flex flex-wrap gap-2 text-xs">
            {r.origin ? <span className={`rounded-full border px-3 py-1 font-medium ${ORIGIN_STYLE[r.origin.label]}`}>{r.origin.label}</span> : null}
            <Link href={permalinkPath(r.owner, r.repo)} prefetch={false} className="rounded-full border border-white/10 px-3 py-1 text-zinc-300 hover:border-violet-400/60">Card and deep pass</Link>
            <Link href={comparePath(r.fullName)} prefetch={false} className="rounded-full border border-white/10 px-3 py-1 text-zinc-300 hover:border-violet-400/60">Compare</Link>
            <a href={`https://github.com/${r.fullName}`} rel="noopener noreferrer" target="_blank" className="rounded-full border border-white/10 px-3 py-1 text-zinc-300 hover:border-violet-400/60">GitHub</a>
          </div>
        </div>
        <div className="flex items-baseline gap-1">
          <span className="text-6xl font-semibold tracking-tight" style={{ color: r.unavailable ? "#a1a1aa" : scoreColor(r.overall) }}>{r.overall}</span>
          <span className="text-lg text-zinc-400">/100</span>
        </div>
      </header>

      {d === null ? (
        <p className="rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-sm text-amber-300">GitHub could not be read for this repo right now, so only the scores are shown. Try again in a minute.</p>
      ) : (
        <>
          {d.partial ? (
            <p className="rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-xs text-amber-300">GitHub answered through its fallback API, so commit sizes, pull request reviews and some counts are missing.</p>
          ) : null}
          <section aria-label="Key numbers" className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            <StatTile label="stars" value={formatCount(d.stats.stars)} />
            <StatTile label="forks" value={formatCount(d.stats.forks)} />
            <StatTile label="commits, 30 days" value={formatCount(d.stats.commits30)} />
            <StatTile label="authors, 30 days" value={formatCount(d.stats.contributors30)} />
            <StatTile label="open issues" value={formatCount(d.stats.openIssues)} hint={`${formatCount(d.stats.staleIssues)} not updated in 180 days`} />
            <StatTile label="issue close time" value={days(d.stats.meanIssueCloseDays)} hint="Mean over the 30 most recently closed issues" />
            <StatTile label="open PRs" value={d.stats.openPrs === null ? "n/a" : formatCount(d.stats.openPrs)} />
            <StatTile label="PR merge time" value={hours(d.stats.meanPrMergeHours)} hint="Mean over the 30 most recently merged PRs" />
            <StatTile label="reviews per merged PR" value={d.stats.meanReviews === null ? "n/a" : String(d.stats.meanReviews)} />
            <StatTile label="releases" value={d.stats.releases === null ? "n/a" : formatCount(d.stats.releases)} hint={d.stats.medianReleaseGapDays === null ? undefined : `Median ${d.stats.medianReleaseGapDays} days between recent releases`} />
            <StatTile label="age" value={days(d.stats.ageDays)} />
            <StatTile label="source files" value={formatCount(d.stats.sourceFiles)} hint={`${formatCount(d.stats.testFiles)} test files, ${formatCount(d.stats.files)} files in all`} />
          </section>
        </>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ChartCard id="pillars" title="Pillars" note="Each pillar is the mean of its genres. Chaos factor is left out.">
          <BarList items={pillars.map((p) => ({ name: p.label, value: p.score ?? 0 }))} max={100} />
          <TableView head={["Pillar", "Score", "Genres"]} rows={pillars.map((p) => [p.label, p.score ?? "n/a", p.count])} />
        </ChartCard>

        {r.origin ? (
          <ChartCard id="origin" title={`Origin estimate: ${r.origin.label}`} note={`${r.origin.confidence} of 100 points, threshold 40, ${originStrength(r.origin.confidence)} call. Heuristic, may be wrong.`}>
            <OriginBreakdownChart signals={r.origin.signals} />
          </ChartCard>
        ) : null}
      </div>

      <ChartCard id="genres" title="All 20 genres" note="Ranked within each pillar. The deep pass on the card page adds 12 code-level genres.">
        <div className="grid grid-cols-1 gap-x-8 gap-y-5 md:grid-cols-2">
          {PILLARS.map((p) => {
            const members = r.genres.filter((g) => g.pillar === p.id).sort((a, b) => b.score - a.score);
            if (members.length === 0) return null;
            return (
              <div key={p.id} className="flex flex-col gap-2">
                <h3 className="text-xs font-medium tracking-wide text-zinc-400 uppercase">{p.label}</h3>
                <ul className="flex flex-col gap-2">
                  {members.map((g) => (
                    <li key={g.id} className="flex flex-col gap-1" title={g.evidence}>
                      <span className="flex justify-between text-xs">
                        <span className="text-zinc-200">{g.label}</span>
                        <span className="tabular-nums" style={{ color: g.id === "chaos-factor" ? "#fbbf24" : scoreColor(g.score) }}>{g.score}</span>
                      </span>
                      <span className="h-1.5 rounded-full bg-white/5">
                        <span className="block h-1.5 rounded-full" style={{ width: `${Math.max(1, g.score)}%`, backgroundColor: g.id === "chaos-factor" ? "#fbbf24" : scoreColor(g.score) }} />
                      </span>
                      <span className="text-[11px] text-zinc-400">{g.evidence}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </ChartCard>

      {d ? (
        <>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <ChartCard id="activity" title="Commit activity" note={`Commits per day across the last ${d.activity.reduce((a, b) => a + b.commits, 0)} commits on the default branch.`}>
              {d.activity.length > 0 ? <ActivityChart days={d.activity} /> : <p className="text-sm text-zinc-400">No commits found.</p>}
              <TableView head={["Day", "Commits", "Added", "Deleted"]} rows={d.activity.map((a) => [a.day, a.commits, a.additions, a.deletions])} />
            </ChartCard>
            <ChartCard id="commit-size" title="Commit size" note="Lines added and deleted per commit, bots, merges and dependency bumps left out.">
              {d.commitBars.length > 0 ? <CommitSizeChart bars={d.commitBars} /> : <p className="text-sm text-zinc-400">Commit sizes are not available for this repo.</p>}
              <TableView head={["Day", "Author", "Added", "Deleted"]} rows={d.commitBars.map((b) => [`${b.day} ${b.subject}`, b.author, b.additions, b.deletions])} />
            </ChartCard>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <ChartCard id="contributors" title="Who wrote the recent commits" note="Share of the last 30 commits by author, bots left out.">
              {d.authors.length > 0 ? <BarList items={d.authors} format={(v) => `${v} commit${v === 1 ? "" : "s"}`} /> : <p className="text-sm text-zinc-400">No authors found.</p>}
              {d.stats.outsidePrShare !== null ? <p className="text-xs text-zinc-400">{d.stats.outsidePrShare}% of recent merged PRs came from people outside the core team.</p> : null}
            </ChartCard>
            <ChartCard id="languages" title="Languages" note="Share of code bytes, as GitHub counts them.">
              {d.languages.length > 0 ? <SegmentedBar items={d.languages} /> : <p className="text-sm text-zinc-400">GitHub reports no languages.</p>}
            </ChartCard>
          </div>

          <ChartCard id="releases" title="Releases" note={d.stats.medianReleaseGapDays === null ? "Recent releases on GitHub." : `The last ${d.releases.length} releases, a median of ${d.stats.medianReleaseGapDays} days apart.`}>
            {d.releases.length > 1 ? <ReleaseTimeline releases={d.releases} /> : <p className="text-sm text-zinc-400">{d.releases.length === 1 ? `One release: ${d.releases[0].tag} on ${d.releases[0].day}.` : "No GitHub releases."}</p>}
            {d.releases.length > 0 ? <TableView head={["Tag", "Published", "Type"]} rows={[...d.releases].reverse().map((x) => [x.tag, x.day, x.prerelease ? "prerelease" : "release"])} /> : null}
          </ChartCard>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <ChartCard id="layout" title="Where the files are" note="Files per top-level folder, vendored code left out.">
              <BarList items={d.directories} format={(v) => formatCount(v)} />
            </ChartCard>
            <ChartCard id="extensions" title="File types" note="Files per extension.">
              <BarList items={d.extensions} format={(v) => formatCount(v)} />
            </ChartCard>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[2fr_1fr]">
            <ChartCard id="dependencies" title="Dependencies" note="Top dependencies from the manifest, checked against the deps.dev index.">
              {d.dependencies.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-xs">
                    <thead>
                      <tr className="text-left text-zinc-400">
                        <th scope="col" className="py-1.5 font-normal">Package</th>
                        <th scope="col" className="py-1.5 font-normal">Declared</th>
                        <th scope="col" className="py-1.5 font-normal">Latest</th>
                        <th scope="col" className="py-1.5 text-right font-normal">Majors behind</th>
                        <th scope="col" className="py-1.5 text-right font-normal">Advisories</th>
                        <th scope="col" className="py-1.5 text-right font-normal">Last release</th>
                      </tr>
                    </thead>
                    <tbody>
                      {d.dependencies.map((x) => (
                        <tr key={x.name} className="border-t border-white/5 text-zinc-300">
                          <td className="py-1.5 font-mono">{x.name}</td>
                          <td className="py-1.5 font-mono text-zinc-400">{x.declared}</td>
                          <td className="py-1.5 font-mono text-zinc-400">{x.latest ?? "n/a"}</td>
                          <td className={`py-1.5 text-right tabular-nums ${x.majorsBehind ? "text-amber-300" : ""}`}>{x.majorsBehind ?? "n/a"}</td>
                          <td className={`py-1.5 text-right tabular-nums ${x.advisories ? "text-red-300" : ""}`}>{x.advisories ?? "n/a"}</td>
                          <td className="py-1.5 text-right tabular-nums">{x.lastReleaseDays === null ? "n/a" : `${x.lastReleaseDays}d ago`}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm text-zinc-400">No supported manifest found (package.json, pyproject.toml, Cargo.toml or go.mod).</p>
              )}
            </ChartCard>
            <ChartCard id="health" title="Repository health files">
              <ul className="flex flex-col gap-2">
                {d.health.map((h) => (
                  <HealthItem key={h.label} label={h.label} present={h.present} />
                ))}
              </ul>
            </ChartCard>
          </div>
        </>
      ) : null}

      {r.unavailable === false ? (
        <>
          <TipsPanel result={r} />
          <AnalysisNotes depth={r.depth} />
        </>
      ) : null}
    </main>
  );
}
