/**
 * Archetype distribution over the 50 most-starred repos pushed since 2025-01-01.
 * Runs the real pipeline (lib/github.ts, lib/scoring/index.ts, lib/archetype.ts).
 *
 *   GITHUB_TOKEN=... npx tsx scripts/archetype-distribution.ts [--json out.json]
 */

import { writeFileSync } from "node:fs";
import { extremes } from "../lib/archetype";
import { fetchRepoData } from "../lib/github";
import { scoreRepo, startOfUtcDay } from "../lib/scoring";
import type { ScoreResult } from "../lib/types";

const QUERY = "pushed:>2025-01-01";
const COUNT = 50;
const CONCURRENCY = 4;

interface Row {
  repo: string;
  result: ScoreResult | null;
  error: string | null;
}

async function searchRepos(): Promise<string[]> {
  const url = `https://api.github.com/search/repositories?q=${encodeURIComponent(QUERY)}&sort=stars&order=desc&per_page=${COUNT}`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN ?? ""}`, "User-Agent": "vibecard", Accept: "application/vnd.github+json" },
  });
  if (res.ok === false) throw new Error(`search failed with ${res.status}`);
  const json = (await res.json()) as { items: { full_name: string }[] };
  return json.items.map((i) => i.full_name);
}

function pad(s: string, n: number): string {
  return s.length >= n ? s : s + " ".repeat(n - s.length);
}

function table(headers: string[], rows: string[][]): string {
  const widths = headers.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i].length)));
  const line = (cells: string[]) => `| ${cells.map((c, i) => pad(c, widths[i])).join(" | ")} |`;
  return [line(headers), `|${widths.map((w) => "-".repeat(w + 2)).join("|")}|`, ...rows.map(line)].join("\n");
}

async function main() {
  const asOf = startOfUtcDay(Date.now());
  const repos = await searchRepos();
  const rows: Row[] = [];
  let next = 0;
  async function worker() {
    while (next < repos.length) {
      const repo = repos[next++];
      const [owner, name] = repo.split("/");
      try {
        const data = await fetchRepoData(owner, name, asOf);
        rows.push({ repo, result: scoreRepo(data, asOf), error: null });
      } catch (err) {
        rows.push({ repo, result: null, error: err instanceof Error ? `${err.name}: ${err.message}` : String(err) });
      }
      process.stderr.write(".");
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  process.stderr.write("\n");
  rows.sort((a, b) => repos.indexOf(a.repo) - repos.indexOf(b.repo));

  const scored = rows.filter((r): r is Row & { result: ScoreResult } => r.result !== null);
  const counts = new Map<string, number>();
  for (const r of scored) counts.set(r.result.archetype, (counts.get(r.result.archetype) ?? 0) + 1);
  const dist = [...counts.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));

  console.log(`Archetype distribution: ${scored.length} of ${rows.length} repos scored (query "${QUERY}", sorted by stars)\n`);
  console.log(table(["archetype", "count", "percent"], dist.map(([a, n]) => [a, String(n), `${((100 * n) / scored.length).toFixed(1)}%`])));

  const degenerate = scored
    .map((r) => {
      const genres = r.result.genres.filter((g) => r.result.notScored.includes(g.id) === false);
      const { high, low } = extremes(genres);
      return { repo: r.repo, high, low };
    })
    .filter((x) => x.high.id === x.low.id);
  console.log(`\nRepos whose top genre equals their bottom genre: ${degenerate.length}\n`);
  console.log(table(["repo", "genre", "score"], degenerate.map((d) => [d.repo, d.high.id, String(d.high.score)])));

  console.log("\nPer repo\n");
  console.log(
    table(
      ["repo", "overall", "archetype", "top", "bottom", "not scored"],
      scored.map((r) => {
        const { high, low } = extremes(r.result.genres.filter((g) => r.result.notScored.includes(g.id) === false));
        return [r.repo, String(r.result.overall), r.result.archetype, `${high.id} ${high.score}`, `${low.id} ${low.score}`, r.result.notScored.join(",")];
      }),
    ),
  );
  const failed = rows.filter((r) => r.error !== null);
  if (failed.length > 0) {
    console.log("\nNot scored (errors)\n");
    console.log(table(["repo", "error"], failed.map((r) => [r.repo, r.error ?? ""])));
  }

  const jsonFlag = process.argv.indexOf("--json");
  if (jsonFlag > 0 && process.argv[jsonFlag + 1]) {
    writeFileSync(process.argv[jsonFlag + 1], JSON.stringify(scored.map((r) => ({ ...r.result, repo: r.repo })), null, 2));
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
