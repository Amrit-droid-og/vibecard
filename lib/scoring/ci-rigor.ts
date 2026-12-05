import type { RepoData } from "../types";
import { type GenreResult, evidence, plural } from "./evidence";
import { boolScore, finalize, interpolate, weighted } from "./signals";
import { hasCi } from "./test-signal";

const TEST_RE =
  /\b(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?test|\bpytest\b|\bcargo\s+(?:test|nextest)|\bgo\s+test|\btox\b|\bnox\b|\bjest\b|\bvitest\b|\bmocha\b|\brspec\b|\bphpunit\b|\bctest\b|make\s+(?:test|check)|gradlew?\b[^\n]*\btest|\bmvn\b[^\n]*\b(?:test|verify)|dotnet\s+test|deno\s+test|\bunittest\b/i;
const LINT_RE =
  /\beslint\b|\bruff\b|\bflake8\b|\bpylint\b|\bclippy\b|golangci|\brubocop\b|\bbiome\b|prettier\s+(?:--check|-c)|black\s+--check|\bmypy\b|\bpyright\b|\btsc\b|typecheck|type-check|cargo\s+fmt|\bgofmt\b|\bshellcheck\b|\blint\b/i;
const BUILD_RE = /\bbuild\b|cargo\s+build|go\s+build|\bcmake\b|\bwebpack\b|\bmake\b|gradlew?\b|\bmvn\b|\bbazel\b/i;

/**
 * CI rigor: GitHub Actions workflows that test, lint and build, run on pull requests and
 * across a matrix. CI on another service (Travis, CircleCI and others) is detected from
 * its config file and scores 50, since its steps are not read.
 */
export function scoreCiRigor(data: RepoData): GenreResult {
  const wf = data.workflows;
  if (wf.length === 0) {
    return hasCi(data) ? { score: 50, evidence: "CI config outside GitHub Actions, steps not read" } : { score: 0, evidence: "No CI config found" };
  }
  const all = wf.map((w) => w.content).join("\n");
  const tests = TEST_RE.test(all);
  const lint = LINT_RE.test(all);
  const build = BUILD_RE.test(all);
  const onPr = /\bpull_request(?:_target)?\b/.test(all);
  const matrix = /\bmatrix\s*:/.test(all);

  return {
    score: finalize(
      weighted(
        [
          [boolScore(tests), 0.3],
          [boolScore(lint), 0.2],
          [boolScore(build), 0.15],
          [boolScore(onPr), 0.15],
          [boolScore(matrix), 0.1],
          [interpolate(wf.length, [[1, 40], [3, 80], [6, 100]]), 0.1],
        ],
        0,
      ),
    ),
    evidence: evidence([
      plural(wf.length, "workflow"),
      tests ? "tests" : "no test step",
      lint ? "lint" : "no lint step",
      onPr ? "runs on PRs" : "not on PRs",
      matrix ? "matrix" : null,
      build ? "build" : null,
    ]),
  };
}
