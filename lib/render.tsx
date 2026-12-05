/**
 * Card renderer. Satori (through @vercel/og) turns the element tree into a 1200x1200 PNG.
 * Rules this file keeps:
 *   - every div has display: flex (Satori requires it; tests walk the tree to check);
 *   - the fonts (Noto Sans Regular and Bold, subset to printable ASCII) come from /assets
 *     on disk, never from the network;
 *   - output depends only on the CardInput, so the same input gives identical bytes
 *     (scores are computed against UTC midnight, so a card is stable within a UTC day and
 *     changes when the repo's GitHub data changes);
 *   - all text is printable ASCII, so the renderer never looks for fallback glyphs;
 *   - the PNG carries a tEXt chunk with the card facts and hash (lib/png-meta.ts), which
 *     scripts/verify-samples.ts reads to keep the README samples honest.
 */

import { readFile } from "node:fs/promises";
import path from "node:path";
import type { CSSProperties, ReactElement } from "react";
import { ImageResponse } from "@vercel/og";
import { RadarChart, radarPoint } from "@/components/RadarChart";
import { cardHash } from "./card-hash";
import { cardMeta, embedCardMeta } from "./png-meta";
import { GENRES } from "./scoring";
import type { CardInput, GenreId } from "./types";

export const CARD_SIZE = 1200;
export const FONT_FILE = "NotoSans-Bold.ttf";
export const FONT_FILE_REGULAR = "NotoSans-Regular.ttf";
export const FONT_NAME = "Noto Sans";
export const DEGRADED_MAX_CHARS = 60;

/** Weights: bold for the repo name, the scores and the archetype pill; regular for the rest. */
const BOLD = 700;
const REGULAR = 400;
export const FOOTER_TEXT = "vibecard.dev";

const RADAR_SIZE = 540;
const RADAR_BOX_W = 1080;
const RADAR_BOX_H = 690;
const LABEL_OFFSET = 34;

/** Score color: red below 40, amber 40 to 70, green above 70. */
export function scoreColor(score: number): string {
  if (score < 40) return "#ef4444";
  if (score <= 70) return "#f59e0b";
  return "#22c55e";
}

/** Printable ASCII only, trimmed and truncated with three dots. */
export function cardText(s: string, max: number): string {
  const clean = s.replace(/[^\x20-\x7E]/g, "").trim();
  return clean.length <= max ? clean : `${clean.slice(0, Math.max(1, max - 3)).trimEnd()}...`;
}

export const DEGRADED_PREFIX = "Not scored: ";

/**
 * The plain line listing genres that could not be scored, or null when none. Sentence
 * case label, lowercase genre names, comma separated, at most 60 characters. When the list
 * is longer it is cut after the last whole genre that fits, never inside a word. When every
 * averaged genre is not scored the line says so instead of listing a few of them.
 */
export function degradedLine(notScored: GenreId[]): string | null {
  if (notScored.length === 0) return null;
  const core = GENRES.filter((g) => g.id !== "chaos-factor");
  if (core.every((g) => notScored.includes(g.id))) return `${DEGRADED_PREFIX}all genres`;
  const labels = notScored.map((id) => (GENRES.find((g) => g.id === id)?.label ?? id).toLowerCase());
  let line = "";
  for (const label of labels) {
    const next = line === "" ? `${DEGRADED_PREFIX}${label}` : `${line}, ${label}`;
    if (next.length > DEGRADED_MAX_CHARS) break;
    line = next;
  }
  // Every genre label fits on its own, so line is never empty; the guard keeps the contract.
  return line === "" ? DEGRADED_PREFIX.trimEnd().replace(/:$/, "") : line;
}

export interface CardFonts {
  regular: ArrayBuffer;
  bold: ArrayBuffer;
}

let fontCache: Promise<CardFonts> | null = null;

async function readAsset(file: string): Promise<ArrayBuffer> {
  const buf = await readFile(path.join(process.cwd(), "assets", file));
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
}

/** Reads both bundled font weights from /assets once per process. */
export function loadCardFonts(): Promise<CardFonts> {
  if (fontCache === null) {
    fontCache = Promise.all([readAsset(FONT_FILE_REGULAR), readAsset(FONT_FILE)]).then(([regular, bold]) => ({ regular, bold }));
  }
  return fontCache;
}

const row: CSSProperties = { display: "flex", flexDirection: "row", alignItems: "center" };
const col: CSSProperties = { display: "flex", flexDirection: "column" };

/** Owner avatar, or when it could not be fetched an 80px circle with the owner's initial. */
export function Avatar({ src, initial }: { src: string | null; initial: string }) {
  if (src) {
    return <img src={src} width={80} height={80} alt="" style={{ width: 80, height: 80, borderRadius: 40 }} />;
  }
  return (
    <div
      style={{
        ...row,
        justifyContent: "center",
        width: 80,
        height: 80,
        borderRadius: 40,
        backgroundColor: "#2e2a4a",
        color: "#c4b5fd",
        fontSize: 38,
        fontWeight: BOLD,
        lineHeight: 1,
      }}
    >
      {initial}
    </div>
  );
}

function AxisLabel({ x, y, align, name, score, accent }: { x: number; y: number; align: "left" | "right" | "center"; name: string; score: number; accent: boolean }) {
  const width = 190;
  const left = align === "center" ? x - width / 2 : align === "right" ? x - width : x;
  const items = align === "center" ? "center" : align === "right" ? "flex-end" : "flex-start";
  return (
    <div style={{ ...col, position: "absolute", left, top: y - 27, width, alignItems: items }}>
      <div style={{ display: "flex", fontSize: 20, fontWeight: REGULAR, color: accent ? "#fbbf24" : "#a1a1aa", lineHeight: 1.1 }}>{name}</div>
      <div style={{ display: "flex", fontSize: 28, fontWeight: BOLD, color: "#f4f4f5", lineHeight: 1.1 }}>{String(score)}</div>
    </div>
  );
}

/** The card element tree. Exported so tests can walk it. */
export function VibeCard({ input }: { input: CardInput }): ReactElement {
  const owner = cardText(input.owner, 40);
  const repo = cardText(input.repo, 30);
  const scores = input.genres.map((g) => g.score);
  const count = scores.length;
  const chaosIndex = input.genres.findIndex((g) => g.id === "chaos-factor");
  const offsetX = (RADAR_BOX_W - RADAR_SIZE) / 2;
  const offsetY = (RADAR_BOX_H - RADAR_SIZE) / 2;
  const center = RADAR_SIZE / 2;
  const notScoredLine = degradedLine(input.notScored ?? []);

  return (
    <div
      style={{
        ...col,
        width: CARD_SIZE,
        height: CARD_SIZE,
        padding: "56px 60px 44px 60px",
        backgroundImage: "linear-gradient(160deg, #0a0a0f 0%, #1a1a2e 100%)",
        color: "#f4f4f5",
        fontFamily: FONT_NAME,
        fontWeight: BOLD,
        justifyContent: "space-between",
      }}
    >
      <div style={{ ...row, justifyContent: "space-between", width: "100%" }}>
        <div style={{ ...row }}>
          <Avatar src={input.avatarDataUri} initial={(owner[0] ?? "V").toUpperCase()} />
          <div style={{ ...col, marginLeft: 28 }}>
            <div style={{ display: "flex", fontSize: 26, fontWeight: REGULAR, color: "#a1a1aa" }}>{owner}</div>
            <div style={{ display: "flex", fontSize: 54, fontWeight: BOLD, color: "#ffffff", lineHeight: 1.1 }}>{repo}</div>
          </div>
        </div>
        <div style={{ ...col, alignItems: "flex-end" }}>
          <div style={{ display: "flex", fontSize: 112, fontWeight: BOLD, color: scoreColor(input.overall), lineHeight: 1 }}>{String(input.overall)}</div>
          <div style={{ display: "flex", fontSize: 20, fontWeight: REGULAR, color: "#a1a1aa", marginTop: 4 }}>overall score</div>
        </div>
      </div>

      <div style={{ display: "flex", position: "relative", width: RADAR_BOX_W, height: RADAR_BOX_H }}>
        <div style={{ display: "flex", position: "absolute", left: offsetX, top: offsetY, width: RADAR_SIZE, height: RADAR_SIZE }}>
          <RadarChart scores={scores} size={RADAR_SIZE} highlight={chaosIndex >= 0 ? [chaosIndex] : []} />
        </div>
        {input.genres.map((g, i) => {
          const p = radarPoint(i, 100, RADAR_SIZE, count, LABEL_OFFSET);
          const dx = p.x - center;
          const align = Math.abs(dx) < 20 ? "center" : dx < 0 ? "right" : "left";
          const nudge = align === "center" ? 0 : dx < 0 ? -6 : 6;
          return (
            <AxisLabel
              key={g.id}
              x={offsetX + p.x + nudge}
              y={offsetY + p.y}
              align={align}
              name={g.short}
              score={g.score}
              accent={g.id === "chaos-factor"}
            />
          );
        })}
      </div>

      <div style={{ ...col, alignItems: "center", width: "100%" }}>
        <div
          style={{
            display: "flex",
            fontSize: 34,
            fontWeight: BOLD,
            padding: "12px 34px",
            borderRadius: 999,
            border: "2px solid #7c3aed",
            backgroundColor: "rgba(124, 58, 237, 0.22)",
            color: "#ede9fe",
          }}
        >
          {cardText(input.archetype, 40)}
        </div>
        <div style={{ display: "flex", fontSize: 30, fontWeight: REGULAR, color: "#d4d4d8", marginTop: 20 }}>{cardText(input.verdict, 60)}</div>
        {notScoredLine ? (
          <div style={{ display: "flex", fontSize: 22, fontWeight: REGULAR, color: "#fbbf24", marginTop: 22 }}>{cardText(notScoredLine, DEGRADED_MAX_CHARS)}</div>
        ) : null}
        <div style={{ display: "flex", fontSize: 22, fontWeight: REGULAR, color: "#71717a", marginTop: notScoredLine ? 14 : 34 }}>{FOOTER_TEXT}</div>
      </div>
    </div>
  );
}

/** Renders the card to PNG bytes, with the card facts in a tEXt chunk. Pass fonts to skip the disk read (tests do). */
export async function renderCardPng(input: CardInput, fonts?: CardFonts): Promise<Buffer> {
  const { regular, bold } = fonts ?? (await loadCardFonts());
  const response = new ImageResponse(<VibeCard input={input} />, {
    width: CARD_SIZE,
    height: CARD_SIZE,
    fonts: [
      { name: FONT_NAME, data: regular, weight: REGULAR, style: "normal" },
      { name: FONT_NAME, data: bold, weight: BOLD, style: "normal" },
    ],
  });
  const png = Buffer.from(await response.arrayBuffer());
  return embedCardMeta(png, cardMeta(input, cardHash(input)));
}
