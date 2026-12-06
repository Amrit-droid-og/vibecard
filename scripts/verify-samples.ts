/**
 * Checks the README sample cards against the product.
 *
 * Offline (always): each samples/*.png carries the card facts in a tEXt chunk; the file
 * name must match the repo in that chunk, the stored hash must match a recomputation from
 * the stored facts, the card must be fully scored, the image must be 1200x1200, and the
 * README alt text must state the same score, archetype and verdict.
 *
 * Live (when GITHUB_TOKEN is set): the real pipeline recomputes each repo's card for the
 * current UTC day from the full GraphQL data and the hash must equal the sample's. Without a token this part is
 * skipped and says so.
 *
 *   npx tsx scripts/verify-samples.ts
 */

import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { cardHash } from "../lib/card-hash";
import { fetchRepoDataWithFallback, resetDataCachesForTest } from "../lib/github";
import { readCardMeta, pngSize, type CardMeta } from "../lib/png-meta";
import { scoreRepo, startOfUtcDay } from "../lib/scoring";
import type { GenreId, RepoData } from "../lib/types";

const ROOT = path.resolve(__dirname, "..");
const SAMPLES = path.join(ROOT, "samples");

function slugFile(repo: string): string {
  return `${repo.toLowerCase().replace("/", "-")}.png`;
}

function hashOf(meta: CardMeta): string {
  return cardHash({
    fullName: meta.repo,
    genres: meta.genres.map(([id, score]) => ({ id: id as GenreId, score })),
    overall: meta.overall,
    archetype: meta.archetype,
    verdict: meta.verdict,
    notScored: meta.notScored as GenreId[],
    depth: meta.depth,
    origin: meta.origin ? { label: meta.origin, confidence: meta.originMeter ?? undefined } : null,
    facts: meta.facts ? { stars: meta.facts[0], forks: meta.facts[1], commits30: meta.facts[2], openIssues: meta.facts[3], releases: meta.facts[4] } : null,
  });
}

/** README alt text for a sample; the same wording as cardAltText in lib/share.ts. */
function sampleAlt(meta: CardMeta): string {
  return `VibeCard for ${meta.repo}: overall score ${meta.overall} across ${meta.genres.length} genres, archetype ${meta.archetype}, ${meta.origin ?? "origin unknown"}. ${meta.verdict}`;
}

const LIVE_ATTEMPTS = 3;

/**
 * Live RepoData from the GraphQL path. The REST fallback reads less (no pull request
 * reviews, fewer counts), so a card built from it differs; comparing a sample against it
 * would report a false mismatch. Retries a slow GraphQL answer, then gives up with null.
 */
async function fullData(repo: string, asOf: number): Promise<RepoData | null> {
  for (let i = 0; i < LIVE_ATTEMPTS; i++) {
    resetDataCachesForTest();
    const data = await fetchRepoDataWithFallback(repo, asOf);
    if (data.unavailable === false && data.source === "graphql") return data;
  }
  return null;
}

async function main(): Promise<number> {
  const readme = readFileSync(path.join(ROOT, "README.md"), "utf8");
  const files = readdirSync(SAMPLES).filter((f) => f.endsWith(".png")).sort();
  const failures: string[] = [];
  const metas: { file: string; meta: CardMeta }[] = [];

  for (const ref of readme.matchAll(/samples\/([A-Za-z0-9._-]+\.png)/g)) {
    if (files.includes(ref[1]) === false) failures.push(`README points at samples/${ref[1]}, which does not exist`);
  }

  for (const file of files) {
    const png = readFileSync(path.join(SAMPLES, file));
    const size = pngSize(png);
    if (size === null || size.width !== 1200 || size.height !== 1200) failures.push(`${file}: not a 1200x1200 PNG`);
    const meta = readCardMeta(png);
    if (meta === null) {
      failures.push(`${file}: no card facts in the PNG, so it was not rendered by the current renderer`);
      continue;
    }
    if (slugFile(meta.repo) !== file) failures.push(`${file}: holds the card for ${meta.repo}, expected file name ${slugFile(meta.repo)}`);
    if (hashOf(meta) !== meta.v) failures.push(`${file}: stored hash ${meta.v} does not match its stored facts`);
    if (meta.notScored.length > 0) failures.push(`${file}: card has genres not scored (${meta.notScored.join(", ")}), samples must be fully scored`);
    if (meta.depth !== "standard") failures.push(`${file}: samples must come from the keyless standard pass`);
    const alt = `alt="${sampleAlt(meta)}"`;
    if (readme.includes(`samples/${file}`) === false) failures.push(`${file}: not referenced by the README`);
    else if (readme.includes(alt) === false) failures.push(`${file}: README alt text does not say ${alt}`);
    metas.push({ file, meta });
    console.log(`${file}: ${meta.repo}, overall ${meta.overall}, ${meta.archetype}, v=${meta.v}`);
  }

  if (process.env.GITHUB_TOKEN) {
    const asOf = startOfUtcDay(Date.now());
    for (const { file, meta } of metas) {
      try {
        const data = await fullData(meta.repo, asOf);
        if (data === null) {
          failures.push(`${file}: live check inconclusive, GitHub GraphQL did not answer in ${LIVE_ATTEMPTS} attempts; run again`);
          continue;
        }
        const live = cardHash(scoreRepo(data, asOf));
        if (live !== meta.v) failures.push(`${file}: live card hash is ${live}, sample has ${meta.v}; regenerate the sample`);
        else console.log(`${file}: matches the live card for ${new Date(asOf).toISOString().slice(0, 10)}`);
      } catch (err) {
        failures.push(`${file}: live check failed (${err instanceof Error ? err.message : String(err)})`);
      }
    }
  } else {
    console.log("live comparison skipped: GITHUB_TOKEN not set");
  }

  if (failures.length > 0) {
    for (const f of failures) console.log(`FAIL: ${f}`);
    return 1;
  }
  console.log(`samples: ${metas.length} of ${files.length} consistent`);
  return 0;
}

main().then(
  (code) => process.exit(code),
  (err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  },
);
