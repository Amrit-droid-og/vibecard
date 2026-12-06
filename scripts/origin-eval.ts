/**
 * Calibration run for the origin classifier against labelled public repos. Internal tool:
 * prints, for each repo, the label, the points and the points with the commit trailer
 * signal removed (so the other signals are tested on repos whose trailers gave them away).
 *
 *   GITHUB_TOKEN=... npx tsx scripts/origin-eval.ts
 *
 * Labels: "vibe" repos are young projects whose commits carry coding tool trailers;
 * "human" repos are long-running projects with many maintainers, some with an occasional
 * tool-assisted commit. Ground truth is approximate; treat the output as a sanity check.
 */

import { fetchRepoDataWithFallback, resetDataCachesForTest } from "../lib/github";
import type { RepoData } from "../lib/types";
import { startOfUtcDay } from "../lib/scoring";
import { VIBE_THRESHOLD, originBreakdown, originPoints, originSignals } from "../lib/scoring/origin";

/** Full GraphQL data, retried: the REST fallback has no commit sizes or reviews. */
async function load(repo: string, asOf: number): Promise<RepoData | null> {
  for (let i = 0; i < 4; i++) {
    resetDataCachesForTest();
    const d = await fetchRepoDataWithFallback(repo, asOf).catch(() => null);
    if (d && d.unavailable === false && d.source === "graphql") return d;
    await new Promise((r) => setTimeout(r, 1500));
  }
  return null;
}

export const EVAL_SET: { repo: string; truth: "vibe" | "human" }[] = [
  { repo: "usenotra/notra-mcp", truth: "vibe" },
  { repo: "usenotra/notra-cli", truth: "vibe" },
  { repo: "dasilvagonchoroskie-cpu/fortaleza-move-site", truth: "vibe" },
  { repo: "Rashidish/robots-for-all", truth: "vibe" },
  { repo: "edotz/git-workflow", truth: "vibe" },
  { repo: "skanehira/sukuna", truth: "vibe" },
  { repo: "CamelGoong/travel_buddy", truth: "vibe" },
  { repo: "darshan192004/dpdp-auditor", truth: "vibe" },
  { repo: "mpospisil/gleanvolt", truth: "vibe" },
  { repo: "mike-north/vaultkeeper", truth: "vibe" },
  { repo: "lukerlewis/lukeos", truth: "vibe" },
  { repo: "NiltonDuarte/milky-xmas", truth: "vibe" },
  { repo: "fluxie-tech/fluxie-inbox", truth: "vibe" },
  { repo: "argus-foundry/argus", truth: "vibe" },
  { repo: "expressjs/express", truth: "human" },
  { repo: "pallets/flask", truth: "human" },
  { repo: "BurntSushi/ripgrep", truth: "human" },
  { repo: "facebook/react", truth: "human" },
  { repo: "backstage/backstage", truth: "human" },
  { repo: "envoyproxy/go-control-plane", truth: "human" },
  { repo: "nuwave/lighthouse", truth: "human" },
  { repo: "sharkdp/bat", truth: "human" },
  { repo: "junegunn/fzf", truth: "human" },
  { repo: "charmbracelet/bubbletea", truth: "human" },
  { repo: "sindresorhus/ky", truth: "human" },
  { repo: "psf/requests", truth: "human" },
  { repo: "tj/commander.js", truth: "human" },
  { repo: "httpie/cli", truth: "human" },
];

async function main() {
  const asOf = startOfUtcDay(Date.now());
  let right = 0;
  let rightAblated = 0;
  let n = 0;
  for (const { repo, truth } of EVAL_SET) {
    const data = await load(repo, asOf);
    if (data === null) {
      console.log(`${repo}: unavailable`);
      continue;
    }
    const s = originSignals(data, asOf);
    const points = originPoints(s);
    const ablated = originPoints({ ...s, trailerCommits: 0 });
    const guess = points >= VIBE_THRESHOLD ? "vibe" : "human";
    const guessAblated = ablated >= VIBE_THRESHOLD ? "vibe" : "human";
    n++;
    if (guess === truth) right++;
    if (guessAblated === truth) rightAblated++;
    const flag = guess === truth ? "ok " : "MISS";
    const why = originBreakdown(s).map((b) => `${b.points > 0 ? "+" : ""}${b.points} ${b.label}`).join("; ");
    console.log(`${flag} ${truth.padEnd(5)} ${String(points).padStart(3)} (no trailers ${String(ablated).padStart(3)}) ${repo}: ${why}`);
  }
  console.log(`accuracy ${right}/${n}, without trailer signal ${rightAblated}/${n}`);
}

main();
