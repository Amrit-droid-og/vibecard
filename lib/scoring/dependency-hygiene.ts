import type { Dependency, Ecosystem, RepoData } from "../types";
import { type GenreResult, evidence, plural } from "./evidence";
import { boolScore, finalize, interpolate, weighted } from "./signals";

/** Score when the repo declares no dependencies: nothing to keep tidy, nothing proven either. */
export const DEPENDENCY_HYGIENE_NONE = 60;

/**
 * True for a spec that accepts any future version, including new majors: empty, *, latest,
 * x, >= without an upper bound, or an || union. Caret and tilde ranges stay inside a major
 * and do not count as open. Go modules are always pinned by go.sum.
 */
export function isOpenSpec(spec: string, ecosystem: Ecosystem): boolean {
  if (ecosystem === "go") return false;
  const s = spec.trim().toLowerCase();
  if (s === "" || s === "*" || s === "latest" || s === "x" || s === "x.x.x") return true;
  if (s.includes("||")) return true;
  if (/^>=?\s*[\w.]+$/.test(s)) return true;
  return false;
}

/**
 * Dependency hygiene: a committed lockfile, few open version ranges, a manageable number of
 * runtime dependencies, and dev tooling kept apart from runtime dependencies (npm and
 * Python). Repos with no declared dependencies score DEPENDENCY_HYGIENE_NONE.
 */
export function scoreDependencyHygiene(data: RepoData): GenreResult {
  const m = data.manifest;
  if (m === null || m.dependencies.length === 0) {
    return { score: DEPENDENCY_HYGIENE_NONE, evidence: m === null ? "No dependency manifest found" : `${m.path} declares no dependencies` };
  }
  const deps: Dependency[] = m.dependencies;
  const runtime = deps.filter((d) => d.dev === false);
  const dev = deps.filter((d) => d.dev);
  const open = deps.filter((d) => isOpenSpec(d.declared, m.ecosystem)).length;
  const openRatio = open / deps.length;
  const names = deps.map((d) => d.name.toLowerCase());
  const duplicates = names.length - new Set(names).size;

  const lockScore = boolScore(data.lockfile !== null);
  const rangeScore = interpolate(openRatio, [[0, 100], [0.1, 70], [0.3, 30], [0.6, 0]]);
  const countScore = interpolate(runtime.length, [[0, 100], [30, 100], [80, 70], [150, 40], [300, 10]]);
  const separationScore = m.ecosystem === "npm" || m.ecosystem === "pypi" ? (runtime.length > 0 && dev.length === 0 && deps.length > 8 ? 40 : 100) : null;
  const duplicatePenalty = Math.min(20, duplicates * 5);

  return {
    score: finalize(weighted([[lockScore, 0.35], [rangeScore, 0.3], [countScore, 0.2], [separationScore, 0.15]], 50) - duplicatePenalty),
    evidence: evidence([
      data.lockfile ? `Lockfile ${data.lockfile.path}` : "No lockfile",
      open === 0 ? "no open version ranges" : `${open} of ${plural(deps.length, "spec")} open ended`,
      plural(runtime.length, "runtime dependency", "runtime dependencies"),
      duplicates > 0 ? plural(duplicates, "duplicate") : null,
    ]),
  };
}
