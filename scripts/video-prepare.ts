/**
 * Prepares the video inputs from the real card render path: loads pallets/flask from
 * GitHub, scores it and renders the card with lib/render.tsx, then writes
 *   remotion/public/generated/card.png   the 1200x1200 card
 *   remotion/public/generated/card.json  the facts the captions show
 *   remotion/public/generated/NotoSans-*.ttf  the bundled fonts from /assets
 * Needs GITHUB_TOKEN. Run with: GITHUB_TOKEN=... npx tsx scripts/video-prepare.ts
 */

import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fetchRepoDataWithFallback, resetDataCachesForTest } from "../lib/github";
import { renderCardPng } from "../lib/render";
import { scoreColor } from "../lib/score-color";
import { scoreRepo, startOfUtcDay } from "../lib/scoring";

const ROOT = process.cwd();
const OUT = path.join(ROOT, "remotion/public/generated");
const REPO = "pallets/flask";

(async () => {
  mkdirSync(OUT, { recursive: true });
  const asOf = startOfUtcDay(Date.now());
  let data = null;
  for (let i = 0; i < 5 && data === null; i++) {
    resetDataCachesForTest();
    const d = await fetchRepoDataWithFallback(REPO, asOf);
    if (d.unavailable === false && d.source === "graphql") data = d;
  }
  if (data === null) throw new Error(`could not load ${REPO}`);
  const r = scoreRepo(data, asOf);
  writeFileSync(path.join(OUT, "card.png"), await renderCardPng({ ...r, avatarDataUri: data.avatarDataUri }));
  writeFileSync(
    path.join(OUT, "card.json"),
    `${JSON.stringify({ repo: r.fullName, overall: r.overall, scoreColor: scoreColor(r.overall), archetype: r.archetype, verdict: r.verdict, genres: r.genres.length }, null, 2)}\n`,
  );
  for (const f of ["NotoSans-Bold.ttf", "NotoSans-Regular.ttf"]) copyFileSync(path.join(ROOT, "assets", f), path.join(OUT, f));
  console.log(`${r.fullName}: ${r.overall}, ${r.archetype}, ${r.verdict}`);
})();
