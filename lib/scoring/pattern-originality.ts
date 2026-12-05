import { type GenreResult, evidence, plural } from "./evidence";
import { extensionOf, isVendored, topLevelDirs } from "../files";
import type { RepoData } from "../types";
import { finalize, interpolate, weighted } from "./signals";

/** Files that create-next-app, create-react-app and Vite templates ship and projects usually delete. */
const SCAFFOLD_MARKERS = [
  "public/next.svg", "public/vercel.svg", "public/file.svg", "public/globe.svg", "public/window.svg",
  "app/page.module.css", "src/app/page.module.css",
  "src/logo.svg", "src/reportWebVitals.js", "src/reportWebVitals.ts", "src/setupTests.js", "src/setupTests.ts",
  "src/App.test.js", "src/App.test.tsx", "public/logo192.png", "public/logo512.png",
  "public/vite.svg", "src/assets/react.svg", "src/assets/vue.svg", "src/assets/svelte.svg",
  "src/components/HelloWorld.vue",
];

/** Opening lines of default template READMEs. */
const README_TEMPLATES = [
  /bootstrapped with \[?`?create-next-app/i,
  /This project was bootstrapped with \[Create React App\]/i,
  /^# Getting Started with Create React App/im,
  /This template provides a minimal setup to get React working in Vite/i,
  /^# React \+ (TypeScript \+ )?Vite/im,
  /^# Vue 3 \+ (TypeScript \+ )?Vite/im,
  /^# create-svelte/im,
  /^# Project Title\s*$/im,
  /^# Welcome to your Expo app/im,
  /^# Astro Starter Kit/im,
];

/** Conventional top-level directory names; anything else counts as structurally novel. */
const COMMON_DIRS = new Set([
  "src", "app", "lib", "public", "components", "pages", "styles", "assets", "static", "utils",
  "scripts", "config", "bin", "cmd", "pkg", "internal", "include", "resources", "res", "images",
  "img", "hooks", "types", "server", "client", "api", "routes", "views", "models", "core",
]);

/** Directories owned by other genres (docs, tests, examples); excluded so they are not counted twice. */
const OTHER_GENRE_DIRS = new Set([
  "docs", "doc", "documentation", "website", "examples", "example", "samples", "demo", "demos",
  "test", "tests", "__tests__", "spec", "specs", "e2e", "benchmarks", "bench",
]);

/**
 * Pattern originality: how far the repo departs from templates, from the share of
 * untouched scaffold files plus template README text, the count of distinct file
 * extensions, and the share of unconventional top-level directories.
 */
export function scorePatternOriginality(data: RepoData): GenreResult {
  if (data.files.length === 0) return { score: 0, evidence: "No files to measure" };
  const paths = data.files.map((f) => f.path);
  const pathSet = new Set(paths);

  const scaffoldHits = SCAFFOLD_MARKERS.filter((m) => pathSet.has(m)).length;
  const boilerplateRatio = scaffoldHits / paths.length;
  const readmeIsTemplate = data.readme !== null && README_TEMPLATES.some((r) => r.test(data.readme ?? ""));
  let boilerplateScore = 100 * (1 - Math.min(1, boilerplateRatio * 4));
  if (readmeIsTemplate) boilerplateScore *= 0.4;

  const ownPaths = paths.filter((p) => isVendored(p) === false);
  const extensions = new Set(ownPaths.map(extensionOf).filter((e) => e.length > 0));
  const extensionScore = interpolate(extensions.size, [[0, 0], [1, 20], [3, 50], [6, 75], [10, 100]]);

  const dirs = topLevelDirs(ownPaths).filter((d) => d.startsWith(".") === false && OTHER_GENRE_DIRS.has(d.toLowerCase()) === false);
  const novel = dirs.filter((d) => COMMON_DIRS.has(d.toLowerCase()) === false).length;
  const noveltyScore = dirs.length === 0 ? null : interpolate(novel / dirs.length, [[0, 20], [0.5, 100]]);

  return {
    score: finalize(weighted([[boilerplateScore, 0.5], [extensionScore, 0.25], [noveltyScore, 0.25]], 0)),
    evidence: evidence([
      readmeIsTemplate ? "Template README" : null,
      scaffoldHits > 0 ? `${plural(scaffoldHits, "template file")} left in place` : "no template leftovers",
      plural(extensions.size, "file type"),
      dirs.length > 0 ? `${novel} of ${dirs.length} top folders unconventional` : null,
    ]),
  };
}
