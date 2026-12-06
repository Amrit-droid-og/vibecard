/**
 * README badge: a small flat SVG in three parts, the product name, the overall score out of
 * 100 (colored like the card: red below 40, amber 40 to 70, green above 70) and the
 * archetype. Pure string building, so the route and the tests share it.
 */

import { scoreColor } from "./score-color";
import type { ScoreResult } from "./types";

export const BADGE_HEIGHT = 20;
const PAD = 6;
const FONT = "Verdana,DejaVu Sans,Geneva,sans-serif";

const NAME_BG = "#3b3552";
const ARCHETYPE_BG = "#5b21b6";
const NOT_SCORED_BG = "#71717a";

/** Approximate advance widths for Verdana at 11px; close enough to size each segment. */
function textWidth(s: string): number {
  let w = 0;
  for (const ch of s) {
    if (ch === " ") w += 3.9;
    else if (/[0-9]/.test(ch)) w += 7;
    else if (/[mwMW]/.test(ch)) w += 9.5;
    else if (/[A-Z]/.test(ch)) w += 7.5;
    else if (/[iljtf.,:;'|]/.test(ch)) w += 3.6;
    else if (ch === "/") w += 4.9;
    else w += 6.6;
  }
  return Math.ceil(w);
}

export function escapeXml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

/** Which badge: the overall score with the archetype, or the origin estimate. */
export type BadgeKind = "score" | "origin";
export const BADGE_KINDS: BadgeKind[] = ["score", "origin"];

type BadgeInput = Pick<ScoreResult, "fullName" | "overall" | "archetype" | "unavailable"> & { origin?: ScoreResult["origin"] };

const ORIGIN_BG: Record<string, string> = { "Vibe-coded": "#b45309", "Made by people": "#0f766e" };

export interface BadgeSegment {
  text: string;
  bg: string;
}

/** The segments a card's badge shows. An unavailable card shows only "not scored". */
export function badgeSegments(r: Pick<ScoreResult, "overall" | "archetype" | "unavailable"> & { origin?: ScoreResult["origin"] }, kind: BadgeKind = "score"): BadgeSegment[] {
  if (r.unavailable || (kind === "origin" && r.origin == null)) return [{ text: "vibecard", bg: NAME_BG }, { text: "not scored", bg: NOT_SCORED_BG }];
  if (kind === "origin" && r.origin) return [{ text: "vibecard", bg: NAME_BG }, { text: r.origin.label, bg: ORIGIN_BG[r.origin.label] }];
  return [
    { text: "vibecard", bg: NAME_BG },
    { text: `${r.overall}/100`, bg: scoreColor(r.overall) },
    { text: r.archetype, bg: ARCHETYPE_BG },
  ];
}

/** Plain description for the SVG title and aria-label. */
export function badgeLabel(r: BadgeInput, kind: BadgeKind = "score"): string {
  if (r.unavailable) return `VibeCard for ${r.fullName}: not scored`;
  if (kind === "origin") return r.origin ? `VibeCard origin estimate for ${r.fullName}: ${r.origin.label}` : `VibeCard for ${r.fullName}: not scored`;
  return `VibeCard for ${r.fullName}: ${r.overall}/100, ${r.archetype}`;
}

/** The badge SVG for a card. */
export function badgeSvg(r: BadgeInput, kind: BadgeKind = "score"): string {
  const segments = badgeSegments(r, kind);
  const widths = segments.map((s) => textWidth(s.text) + PAD * 2);
  const total = widths.reduce((a, b) => a + b, 0);
  const label = escapeXml(badgeLabel(r, kind));
  let x = 0;
  const rects: string[] = [];
  const texts: string[] = [];
  segments.forEach((s, i) => {
    const w = widths[i];
    const cx = x + w / 2;
    rects.push(`<rect x="${x}" width="${w}" height="${BADGE_HEIGHT}" fill="${s.bg}"/>`);
    const t = escapeXml(s.text);
    texts.push(`<text x="${cx}" y="15" fill="#010101" fill-opacity=".3">${t}</text><text x="${cx}" y="14">${t}</text>`);
    x += w;
  });
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${total}" height="${BADGE_HEIGHT}" role="img" aria-label="${label}">`,
    `<title>${label}</title>`,
    `<linearGradient id="s" x2="0" y2="100%"><stop offset="0" stop-color="#bbb" stop-opacity=".1"/><stop offset="1" stop-opacity=".1"/></linearGradient>`,
    `<clipPath id="r"><rect width="${total}" height="${BADGE_HEIGHT}" rx="3" fill="#fff"/></clipPath>`,
    `<g clip-path="url(#r)">${rects.join("")}<rect width="${total}" height="${BADGE_HEIGHT}" fill="url(#s)"/></g>`,
    `<g fill="#fff" text-anchor="middle" font-family="${FONT}" font-size="11">${texts.join("")}</g>`,
    `</svg>`,
  ].join("");
}
