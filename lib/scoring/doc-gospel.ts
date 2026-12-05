import { basename, isVendored } from "../files";
import type { RepoData } from "../types";
import { boolScore, finalize, hasDirSegment, hasFileIn, interpolate, weighted } from "./signals";

/** Number of fenced code blocks (``` or ~~~ pairs, or reST code-block directives). */
export function countCodeFences(readme: string): number {
  const fenceLines = readme.split(/\r?\n/).filter((l) => /^\s*(```|~~~)/.test(l)).length;
  const rst = (readme.match(/^\s*\.\. code(-block)?::/gm) ?? []).length;
  return Math.floor(fenceLines / 2) + rst;
}

/**
 * Doc gospel: README length, code-fence count, and presence of an examples directory, API
 * docs, CONTRIBUTING, a LICENSE and a docs directory.
 */
export function scoreDocGospel(data: RepoData): number {
  const files = data.files.filter((f) => isVendored(f.path) === false);
  const readme = data.readme ?? "";

  const lengthScore = interpolate(readme.trim().length, [[0, 0], [300, 30], [1500, 70], [4000, 90], [8000, 100]]);
  const fenceScore = interpolate(countCodeFences(readme), [[0, 0], [1, 40], [3, 70], [6, 100]]);

  const hasExamples = hasDirSegment(files, ["examples", "example", "samples", "demo", "demos"]);
  const hasApiDocs = files.some((f) => {
    const p = f.path.toLowerCase();
    const b = basename(p);
    return (
      /^(docs?|documentation|website)\/(.*\/)?(api|reference)([\/.-]|$)/.test(p) ||
      /^(openapi|swagger)\.(json|ya?ml)$/.test(b) ||
      b === "typedoc.json" || b === "jsdoc.json" || b === ".jsdoc.json" || b === "api.md" || b === "doxyfile"
    );
  });
  const hasContributing = hasFileIn(files, ["CONTRIBUTING.md", "CONTRIBUTING.rst", "CONTRIBUTING.txt", "CONTRIBUTING"], ["", ".github", "docs"]);
  const hasLicense =
    data.license !== null ||
    files.some((f) => f.path.includes("/") === false && /^(license|licence|copying)(\.|-|$)/i.test(f.path));
  const hasDocsDir = hasDirSegment(files, ["docs", "doc", "documentation", "website"], true);

  return finalize(
    weighted(
      [
        [lengthScore, 0.25],
        [fenceScore, 0.15],
        [boolScore(hasExamples), 0.1],
        [boolScore(hasApiDocs), 0.1],
        [boolScore(hasContributing), 0.1],
        [boolScore(hasLicense), 0.15],
        [boolScore(hasDocsDir), 0.15],
      ],
      0,
    ),
  );
}
