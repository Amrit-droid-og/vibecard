/**
 * Builds the landing page gallery: real standard-pass cards for well-known public repos,
 * rendered by lib/render.tsx from live GitHub data, saved as 600px WebP thumbnails in
 * public/gallery/ with their facts in content/gallery.json. Needs GITHUB_TOKEN.
 * Run with: GITHUB_TOKEN=... npx tsx scripts/make-gallery.ts
 */

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { fetchRepoDataWithFallback, resetDataCachesForTest } from "../lib/github";
import { renderCardPng } from "../lib/render";
import { scoreRepo, startOfUtcDay } from "../lib/scoring";
import { cardAltText } from "../lib/share";
import { GALLERY_REPOS } from "../content/landing";

const ROOT = process.cwd();
const OUT = path.join(ROOT, "public/gallery");

(async () => {
  mkdirSync(OUT, { recursive: true });
  const asOf = startOfUtcDay(Date.now());
  const entries = [];
  for (const slug of GALLERY_REPOS) {
    let data = null;
    for (let i = 0; i < 5 && data === null; i++) {
      resetDataCachesForTest();
      const d = await fetchRepoDataWithFallback(slug, asOf);
      if (d.unavailable === false && d.source === "graphql") data = d;
    }
    if (data === null) {
      console.log(`${slug}: could not load full data`);
      process.exitCode = 1;
      continue;
    }
    const r = scoreRepo(data, asOf);
    const png = await renderCardPng({ ...r, avatarDataUri: data.avatarDataUri });
    const file = `${r.fullName.toLowerCase().replace("/", "-")}.webp`;
    await sharp(png).resize(600, 600).webp({ quality: 82 }).toFile(path.join(OUT, file));
    entries.push({
      repo: r.fullName,
      image: `/gallery/${file}`,
      overall: r.overall,
      archetype: r.archetype,
      verdict: r.verdict,
      origin: r.origin?.label ?? null,
      notScored: r.notScored.length,
      alt: cardAltText(r),
    });
    console.log(`${r.fullName}: ${r.overall}, ${r.archetype}, ${r.origin?.label}, not scored ${r.notScored.length}`);
  }
  writeFileSync(path.join(ROOT, "content/gallery.json"), `${JSON.stringify({ scoredOn: new Date(asOf).toISOString().slice(0, 10), cards: entries }, null, 2)}\n`);
})();
