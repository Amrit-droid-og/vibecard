import type { RepoData } from "../types";
import { type GenreResult, evidence } from "./evidence";
import { boolScore, finalize, weighted } from "./signals";

const LICENSE_FILE_RE = /^(LICEN[CS]E|COPYING|UNLICENSE)([.-][\w.-]*)?$/i;
const HEADER_RE = /SPDX-License-Identifier:|Copyright\s+(\(c\)|\d{4})/i;
const MANIFEST_LICENSE_RE = /"license"\s*:\s*"[^"]+"|^\s*license\s*=|^\s*license-file\s*=/m;

/**
 * License clarity: a license GitHub recognizes as an SPDX identifier, a license file at the
 * root, the license declared in the package manifest, and license or copyright headers in
 * sampled source files.
 */
export function scoreLicenseClarity(data: RepoData): GenreResult {
  const spdx = data.license !== null && /^(NOASSERTION|other)$/i.test(data.license) === false ? data.license : null;
  const file = data.files.some((f) => f.path.includes("/") === false && LICENSE_FILE_RE.test(f.path));
  const declared = data.rootConfigs.some((c) => MANIFEST_LICENSE_RE.test(c.content));
  const headers = data.sourceSamples.length === 0 ? null : data.sourceSamples.some((s) => HEADER_RE.test(s.content.slice(0, 2000)));

  const spdxScore = spdx ? 100 : file ? 50 : 0;
  return {
    score: finalize(weighted([[spdxScore, 0.6], [boolScore(file), 0.2], [data.rootConfigs.length === 0 ? null : boolScore(declared), 0.1], [headers === null ? null : headers ? 100 : 50, 0.1]], 0)),
    evidence: evidence([
      spdx ? `${spdx} license` : file ? "License file GitHub does not recognize" : "No license",
      file ? "license file" : null,
      declared ? "declared in manifest" : null,
      headers ? "source headers" : null,
    ]),
  };
}
