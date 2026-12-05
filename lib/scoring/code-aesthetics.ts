import { type GenreResult, evidence, formatCount } from "./evidence";
import { basename, dirname, isSourceFile } from "../files";
import type { RepoData } from "../types";
import { boolScore, finalize, interpolate, weighted } from "./signals";

const LINT_CONFIGS = new Set([
  ".eslintrc", ".eslintrc.js", ".eslintrc.cjs", ".eslintrc.json", ".eslintrc.yml", ".eslintrc.yaml",
  "eslint.config.js", "eslint.config.mjs", "eslint.config.cjs", "eslint.config.ts", "eslint.config.mts",
  ".pylintrc", "pylintrc", "ruff.toml", ".ruff.toml", ".flake8", ".golangci.yml", ".golangci.yaml",
  ".golangci.toml", "clippy.toml", ".clippy.toml", ".rubocop.yml", "biome.json", "biome.jsonc",
  ".stylelintrc", ".stylelintrc.json", "stylelint.config.js", "tslint.json", ".swiftlint.yml",
  "detekt.yml", ".credo.exs", "phpcs.xml", "phpcs.xml.dist", ".jshintrc", "deno.json", "deno.jsonc",
  ".oxlintrc.json", "oxlintrc.json", ".markdownlint.json", "analysis_options.yaml",
]);

const FORMAT_CONFIGS = new Set([
  ".prettierrc", ".prettierrc.json", ".prettierrc.js", ".prettierrc.cjs", ".prettierrc.mjs",
  ".prettierrc.yml", ".prettierrc.yaml", ".prettierrc.toml", "prettier.config.js", "prettier.config.cjs",
  "prettier.config.mjs", "prettier.config.ts", ".editorconfig", "rustfmt.toml", ".rustfmt.toml",
  ".clang-format", "biome.json", "biome.jsonc", ".style.yapf", ".isort.cfg", "dprint.json",
  ".dprint.json", ".scalafmt.conf", ".swiftformat", ".php-cs-fixer.php", ".php-cs-fixer.dist.php",
  "deno.json", "deno.jsonc", ".formatter.exs", ".jsbeautifyrc",
]);

/** Lint settings kept inside package.json or pyproject.toml, or a lint step in CI. */
const LINT_IN_CONFIG = /"eslintConfig"\s*:|^\[tool\.(ruff|pylint|flake8|mypy)[\].]/m;
const LINT_IN_CI = /\b(eslint|clippy|golangci|ruff check|ruff\b|flake8|pylint|rubocop|biome (lint|check|ci)|oxlint|swiftlint|ktlint|detekt|stylelint)\b/i;
/** Formatter settings kept inside package.json or pyproject.toml, or a format check in CI. */
const FORMAT_IN_CONFIG = /"prettier"\s*:\s*[{"]|^\[tool\.(black|isort|ruff\.format|yapf)[\].]/m;
const FORMAT_IN_CI = /\b(prettier|cargo fmt|rustfmt|gofmt|black --check|black \.|ruff format|dprint check|clang-format|biome (format|check|ci)|mix format|dart format)\b/i;
/** Languages whose toolchain ships a standard formatter (gofmt, rustfmt). */
const BUILTIN_FORMATTER = new Set(["Go", "Rust"]);

type NameStyle = "kebab" | "snake" | "camel" | "pascal" | "flat";

/** Classifies a basename stem; "flat" (single lowercase word) is compatible with any style. */
export function nameStyle(stem: string): NameStyle | null {
  if (/^[a-z0-9]+$/.test(stem)) return "flat";
  if (/^[a-z0-9]+(-[a-z0-9]+)+$/.test(stem)) return "kebab";
  if (/^[a-z0-9]+(_[a-z0-9]+)+$/.test(stem)) return "snake";
  if (/^[a-z][a-z0-9]*([A-Z][a-z0-9]*)+$/.test(stem)) return "camel";
  if (/^[A-Z][a-z0-9]*([A-Z][a-z0-9]*)*$/.test(stem)) return "pascal";
  return null;
}

/** Share of source files per directory that follow that directory's dominant naming style. */
export function namingConsistency(paths: string[]): number | null {
  const byDir = new Map<string, Map<string, number>>();
  for (const p of paths) {
    const stem = basename(p).split(".")[0];
    const style = nameStyle(stem);
    if (style === "flat") continue;
    const key = style ?? "mixed";
    const dir = dirname(p);
    const counts = byDir.get(dir) ?? new Map<string, number>();
    counts.set(key, (counts.get(key) ?? 0) + 1);
    byDir.set(dir, counts);
  }
  let consistent = 0;
  let total = 0;
  for (const counts of byDir.values()) {
    let dirTotal = 0;
    let best = 0;
    for (const [style, n] of counts) {
      dirTotal += n;
      if (style !== "mixed" && n > best) best = n;
    }
    consistent += best;
    total += dirTotal;
  }
  return total === 0 ? null : consistent / total;
}

/**
 * Code aesthetics: presence of a lint config and a formatter config (as files, as settings in
 * package.json or pyproject.toml, or as CI steps), naming-convention
 * consistency per directory across the file tree, and the size of the largest source file.
 */
export function scoreCodeAesthetics(data: RepoData): GenreResult {
  const shallow = data.files.filter((f) => f.path.split("/").length <= 2);
  const configs = data.rootConfigs.map((c) => c.content);
  const ci = data.workflows.map((w) => w.content);
  const hasLint =
    shallow.some((f) => LINT_CONFIGS.has(basename(f.path))) ||
    configs.some((c) => LINT_IN_CONFIG.test(c)) ||
    ci.some((c) => LINT_IN_CI.test(c));
  const hasFormatter =
    BUILTIN_FORMATTER.has(data.primaryLanguage ?? "") ||
    shallow.some((f) => FORMAT_CONFIGS.has(basename(f.path))) ||
    configs.some((c) => FORMAT_IN_CONFIG.test(c)) ||
    ci.some((c) => FORMAT_IN_CI.test(c));

  const sources = data.files.filter((f) => isSourceFile(f.path));
  const consistency = namingConsistency(sources.map((f) => f.path));
  const namingScore = consistency === null ? null : interpolate(consistency, [[0.5, 0], [0.75, 50], [0.9, 80], [1, 100]]);

  let maxBytes = 0;
  for (const f of sources) if (f.size > maxBytes) maxBytes = f.size;
  const maxSizeScore =
    sources.length === 0 ? null : interpolate(maxBytes / 1024, [[20, 100], [50, 85], [100, 60], [250, 25], [500, 0]]);

  return {
    score: finalize(
      weighted([[boolScore(hasLint), 0.3], [boolScore(hasFormatter), 0.25], [namingScore, 0.25], [maxSizeScore, 0.2]], 0),
    ),
    evidence: evidence([
      hasLint ? "Lint config" : "No lint config",
      hasFormatter ? "formatter" : "no formatter",
      consistency === null ? null : `${Math.round(consistency * 100)}% consistent file names`,
      sources.length === 0 ? null : `largest file ${formatCount(maxBytes / 1024)} KB`,
    ]),
  };
}
