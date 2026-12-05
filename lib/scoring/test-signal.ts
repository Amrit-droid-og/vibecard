import { type GenreResult, evidence, plural } from "./evidence";
import { basename, isSourceFile, isTestFile, isVendored } from "../files";
import type { RepoData } from "../types";
import { boolScore, finalize, interpolate, weighted } from "./signals";

const CI_FILES = [
  ".gitlab-ci.yml", ".travis.yml", "azure-pipelines.yml", "Jenkinsfile", "bitbucket-pipelines.yml",
  ".drone.yml", "appveyor.yml", ".appveyor.yml", "cloudbuild.yaml",
];

const COVERAGE_FILES = new Set([
  ".nycrc", ".nycrc.json", ".nycrc.yml", ".nycrc.yaml", "codecov.yml", ".codecov.yml", ".coveragerc",
  ".c8rc", ".c8rc.json", "coveralls.yml", ".coveralls.yml", "tarpaulin.toml", ".simplecov",
]);

/** Count of first-party test files. */
export function countTestFiles(data: RepoData): number {
  return data.files.filter((f) => isTestFile(f.path) && isVendored(f.path) === false).length;
}

/** True when the repo has any CI configuration. */
export function hasCi(data: RepoData): boolean {
  if (data.workflows.length > 0) return true;
  const roots = new Set(data.files.map((f) => f.path));
  return CI_FILES.some((f) => roots.has(f)) || data.files.some((f) => f.path.startsWith(".circleci/") || f.path.startsWith(".buildkite/") || /^\.github\/workflows\/.+\.ya?ml$/.test(f.path));
}

/**
 * Test signal: ratio of test files to source files, presence of CI, and presence of a
 * coverage configuration (a coverage config file, coverage settings in package.json or
 * pyproject.toml, or a coverage step in a workflow).
 */
export function scoreTestSignal(data: RepoData): GenreResult {
  const sources = data.files.filter((f) => isSourceFile(f.path)).length;
  const tests = countTestFiles(data);
  const ratioScore =
    sources === 0 && tests === 0 ? null : interpolate(tests / Math.max(1, sources), [[0, 0], [0.1, 40], [0.3, 75], [0.6, 100]]);

  const hasCoverage =
    data.files.some((f) => COVERAGE_FILES.has(basename(f.path).toLowerCase()) && f.path.split("/").length <= 2) ||
    data.workflows.some((w) => /codecov|coveralls|--coverage|coverage report|pytest-cov|cov-report|c8 |nyc /i.test(w.content)) ||
    data.rootConfigs.some((c) => /^\[tool\.coverage|"coverageThreshold"\s*:|"(test:)?coverage"\s*:/m.test(c.content));
  const ci = hasCi(data);

  return {
    score: finalize(weighted([[ratioScore, 0.5], [boolScore(ci), 0.3], [boolScore(hasCoverage), 0.2]], 0)),
    evidence: evidence([
      `${plural(tests, "test file")} for ${plural(sources, "source file")}`,
      ci ? "CI" : "no CI",
      hasCoverage ? "coverage config" : "no coverage config",
    ]),
  };
}
