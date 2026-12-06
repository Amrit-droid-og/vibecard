/**
 * Card facts stored inside the PNG as a tEXt chunk, so a saved card (and the README
 * samples) can be checked against the live computation without decoding pixels.
 */

import type { ScoreResult } from "./types";

export const META_KEYWORD = "vibecard";

/** What the chunk holds: enough to recompute the card hash and compare the README copy. */
export interface CardMeta {
  repo: string;
  overall: number;
  archetype: string;
  verdict: string;
  genres: [string, number][];
  notScored: string[];
  depth: "standard" | "deep";
  /** Origin label shown on the card, or null. */
  origin: string | null;
  /** Origin meter value (0-100) shown on the card, or null. */
  originMeter: number | null;
  /** Stat strip counts: stars, forks, commits in 30 days, open issues, releases. */
  facts: [number, number, number, number, number | null] | null;
  /** Card hash (lib/card-hash.ts) at render time. */
  v: string;
}

export function cardMeta(r: ScoreResult, v: string): CardMeta {
  return {
    repo: r.fullName,
    overall: r.overall,
    archetype: r.archetype,
    verdict: r.verdict,
    genres: r.genres.map((g) => [g.id, g.score]),
    notScored: [...r.notScored],
    depth: r.depth,
    origin: r.origin?.label ?? null,
    originMeter: r.origin?.confidence ?? null,
    facts: r.facts ? [r.facts.stars, r.facts.forks, r.facts.commits30, r.facts.openIssues, r.facts.releases] : null,
    v,
  };
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Inserts a tEXt chunk with the card facts right before IEND. Text is printable ASCII JSON. */
export function embedCardMeta(png: Buffer, meta: CardMeta): Buffer {
  const iend = png.length - 12;
  if (png.toString("ascii", iend + 4, iend + 8) !== "IEND") throw new Error("not a complete PNG");
  const text = JSON.stringify(meta).replace(/[^\x20-\x7e]/g, "");
  const data = Buffer.concat([Buffer.from(META_KEYWORD, "latin1"), Buffer.from([0]), Buffer.from(text, "latin1")]);
  const type = Buffer.from("tEXt", "ascii");
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([type, data])));
  return Buffer.concat([png.subarray(0, iend), len, type, data, crc, png.subarray(iend)]);
}

/** Reads the card facts back, or null when the PNG has no valid vibecard chunk. */
export function readCardMeta(png: Buffer): CardMeta | null {
  if (png.length < 33 || png.toString("ascii", 1, 4) !== "PNG") return null;
  let off = 8;
  while (off + 12 <= png.length) {
    const len = png.readUInt32BE(off);
    const type = png.toString("ascii", off + 4, off + 8);
    if (off + 12 + len > png.length) return null;
    if (type === "tEXt") {
      const data = png.subarray(off + 8, off + 8 + len);
      const crc = png.readUInt32BE(off + 8 + len);
      const sep = data.indexOf(0);
      if (sep > 0 && data.toString("latin1", 0, sep) === META_KEYWORD && crc === crc32(png.subarray(off + 4, off + 8 + len))) {
        try {
          return JSON.parse(data.toString("latin1", sep + 1)) as CardMeta;
        } catch {
          return null;
        }
      }
    }
    if (type === "IEND") break;
    off += 12 + len;
  }
  return null;
}

/** Width and height from the IHDR chunk. */
export function pngSize(png: Buffer): { width: number; height: number } | null {
  if (png.length < 24 || png.toString("ascii", 12, 16) !== "IHDR") return null;
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
}
