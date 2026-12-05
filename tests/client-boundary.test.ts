import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Server files may render client components but must not call functions or read values
 * exported from a "use client" module: Next replaces those with client references, so a
 * call from generateMetadata or a route throws at runtime even though vitest runs it fine.
 * Allowed imports from client modules are components (PascalCase) and types.
 */

const ROOT = path.resolve(__dirname, "..");

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(f) ? [p] : [];
  });
}

const isClient = (p: string) => /^\s*["']use client["']/.test(readFileSync(p, "utf8"));

function resolveImport(spec: string, from: string): string | null {
  const base = spec.startsWith("@/") ? path.join(ROOT, spec.slice(2)) : spec.startsWith(".") ? path.resolve(path.dirname(from), spec) : null;
  if (base === null) return null;
  for (const ext of [".tsx", ".ts", "/index.tsx", "/index.ts"]) {
    try {
      if (statSync(base + ext).isFile()) return base + ext;
    } catch {
      // try the next extension
    }
  }
  return null;
}

describe("client boundary", () => {
  it("server files import only components and types from client modules", () => {
    const offenders: string[] = [];
    for (const file of [...files(path.join(ROOT, "app")), ...files(path.join(ROOT, "lib"))]) {
      if (isClient(file)) continue;
      const src = readFileSync(file, "utf8");
      for (const m of src.matchAll(/^import\s+(type\s+)?\{([^}]*)\}\s+from\s+["']([^"']+)["']/gm)) {
        if (m[1]) continue;
        const target = resolveImport(m[3], file);
        if (target === null || isClient(target) === false) continue;
        for (const raw of m[2].split(",")) {
          const name = raw.trim().replace(/^type\s+/, "");
          if (name === "" || raw.trim().startsWith("type ")) continue;
          if (/^[A-Z]/.test(name) === false) offenders.push(`${path.relative(ROOT, file)} imports ${name} from ${m[3]}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});
