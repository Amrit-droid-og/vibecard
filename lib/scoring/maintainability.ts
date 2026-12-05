import { type GenreResult, evidence } from "./evidence";
import { isSourceFile, quantile } from "../files";
import type { RepoData, SourceSample } from "../types";
import { finalize, interpolate, median, weighted } from "./signals";

/** Neutral score when there is no source code to measure. */
export const MAINTAINABILITY_UNKNOWN = 50;

const FUNCTION_RE =
  /\bfunction\b|=>|^\s*(async\s+)?def\s+\w+|\bfn\s+\w+|\bfunc\s+|\bfun\s+\w+|^\s*(public|private|protected|internal|static)\s+[\w<>\[\],.?\s]+\s+\w+\s*\(|^\s*sub\s+\w+/gm;

/** TODO and FIXME markers per 1000 non-blank lines across the samples; null without lines. */
export function todoDensity(samples: SourceSample[]): number | null {
  let lines = 0;
  let markers = 0;
  for (const s of samples) {
    for (const line of s.content.split(/\r?\n/)) {
      if (line.trim().length === 0) continue;
      lines++;
      if (/\b(TODO|FIXME)\b/.test(line)) markers++;
    }
  }
  return lines === 0 ? null : (markers * 1000) / lines;
}

/** Non-blank lines per function-like declaration across the samples; null without lines. */
export function linesPerFunction(samples: SourceSample[]): number | null {
  let lines = 0;
  let functions = 0;
  for (const s of samples) {
    lines += s.content.split(/\r?\n/).filter((l) => l.trim().length > 0).length;
    functions += (s.content.match(FUNCTION_RE) ?? []).length;
  }
  return lines === 0 ? null : lines / Math.max(1, functions);
}

/**
 * Maintainability: median and 90th percentile source file size, TODO and FIXME density,
 * and average function length estimated from sampled source files.
 */
export function scoreMaintainability(data: RepoData): GenreResult {
  const sizes = data.files.filter((f) => isSourceFile(f.path)).map((f) => f.size / 1024);
  const med = median(sizes);
  const medianScore = med === null ? null : interpolate(med, [[4, 100], [8, 85], [16, 60], [32, 30], [64, 5]]);
  const p90Score = sizes.length === 0 ? null : interpolate(quantile(sizes, 0.9), [[16, 100], [40, 60], [100, 20], [200, 0]]);

  const density = todoDensity(data.sourceSamples);
  const todoScore = density === null ? null : interpolate(density, [[0, 100], [2, 80], [5, 55], [10, 30], [20, 0]]);

  const fnLines = linesPerFunction(data.sourceSamples);
  const functionScore = fnLines === null ? null : interpolate(fnLines, [[15, 100], [30, 75], [60, 40], [120, 10]]);

  return {
    score: finalize(
      weighted([[medianScore, 0.3], [p90Score, 0.2], [todoScore, 0.25], [functionScore, 0.25]], MAINTAINABILITY_UNKNOWN),
    ),
    evidence:
      med === null
        ? "No source code to measure"
        : evidence([
            `median source file ${med < 10 ? med.toFixed(1) : Math.round(med)} KB`,
            density === null ? null : density === 0 ? "no TODOs" : `${density.toFixed(1)} TODOs per 1k lines`,
            fnLines === null ? null : `${Math.round(fnLines)} lines per function`,
          ]),
  };
}
