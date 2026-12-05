/**
 * Path classification shared by the data layer (to pick source samples) and the scoring
 * layer. Pure string functions, no I/O.
 */

const SOURCE_EXTENSIONS = new Set([
  "ts", "tsx", "js", "jsx", "mjs", "cjs", "py", "go", "rs", "java", "kt", "kts", "rb", "php",
  "c", "h", "cc", "cpp", "cxx", "hpp", "hh", "cs", "swift", "m", "mm", "scala", "ex", "exs",
  "erl", "hs", "lua", "dart", "vue", "svelte", "astro", "sh", "bash", "zig", "clj", "cljs",
  "ml", "mli", "r", "jl", "nim", "fs", "fsx", "groovy", "pl", "pm", "elm", "v", "sol",
]);

const VENDORED_SEGMENTS = new Set([
  "node_modules", "vendor", "third_party", "third-party", "thirdparty", "dist", "build", "out",
  ".next", ".nuxt", "target", "bower_components", "Pods", "__pycache__", ".venv", "venv",
  "site-packages", "coverage", ".yarn", "external", "deps",
]);

const TEST_DIR_SEGMENTS = new Set(["test", "tests", "__tests__", "spec", "specs", "testing", "e2e", "__test__", "testdata", "fixtures", "__mocks__"]);

/** Lowercased extension without the dot, or "" when the basename has none. */
export function extensionOf(path: string): string {
  const base = basename(path);
  const dot = base.lastIndexOf(".");
  if (dot <= 0 || dot === base.length - 1) return "";
  return base.slice(dot + 1).toLowerCase();
}

export function basename(path: string): string {
  const slash = path.lastIndexOf("/");
  return slash === -1 ? path : path.slice(slash + 1);
}

export function dirname(path: string): string {
  const slash = path.lastIndexOf("/");
  return slash === -1 ? "" : path.slice(0, slash);
}

/** True for vendored, generated or build output paths. */
export function isVendored(path: string): boolean {
  const segments = path.split("/");
  for (let i = 0; i < segments.length - 1; i++) {
    if (VENDORED_SEGMENTS.has(segments[i])) return true;
  }
  const base = basename(path).toLowerCase();
  return base.endsWith(".min.js") || base.endsWith(".min.css") || base.endsWith(".bundle.js") || base.endsWith(".map");
}

/** True for test files by name or by directory. */
export function isTestFile(path: string): boolean {
  if (SOURCE_EXTENSIONS.has(extensionOf(path)) === false) return false;
  const base = basename(path).toLowerCase();
  if (/\.(test|spec)\.[a-z0-9]+$/.test(base)) return true;
  if (/^test_.*\.py$/.test(base) || /_test\.(py|go|rb|exs|ex|dart)$/.test(base)) return true;
  if (/(Test|Tests|Spec)\.(java|kt|scala|cs|swift|php)$/.test(basename(path))) return true;
  const segments = path.split("/");
  for (let i = 0; i < segments.length - 1; i++) {
    if (TEST_DIR_SEGMENTS.has(segments[i].toLowerCase())) return true;
  }
  return false;
}

/** True for first-party, non-test source code. */
export function isSourceFile(path: string): boolean {
  if (SOURCE_EXTENSIONS.has(extensionOf(path)) === false) return false;
  if (isVendored(path)) return false;
  if (basename(path).endsWith(".d.ts")) return false;
  return isTestFile(path) === false;
}

/** True for any path under a hidden top-level directory such as .github. */
export function isHiddenPath(path: string): boolean {
  return path.startsWith(".") || path.includes("/.");
}

/** Top-level directory names that contain at least one file, sorted. */
export function topLevelDirs(paths: string[]): string[] {
  const dirs = new Set<string>();
  for (const p of paths) {
    const slash = p.indexOf("/");
    if (slash > 0) dirs.add(p.slice(0, slash));
  }
  return [...dirs].sort();
}

/** Value at quantile q (0-1) of a numeric array; 0 for an empty array. */
export function quantile(values: number[], q: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor(q * (sorted.length - 1))));
  return sorted[idx];
}

/** Deterministic string comparison independent of locale. */
export function byString(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
