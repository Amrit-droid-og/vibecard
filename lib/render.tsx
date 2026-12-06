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
import { scoreColor } from "./score-color";
import { GENRE_INFO, STANDARD_GENRE_IDS, pillarScores, type Depth } from "./genres";
import { formatCount } from "./scoring/evidence";
import { VIBE_THRESHOLD } from "./scoring/origin";
import type { CardFacts, CardInput, GenreId, OriginClassification } from "./types";

export const CARD_SIZE = 1200;
export const FONT_FILE = "NotoSans-Bold.ttf";
export const FONT_FILE_REGULAR = "NotoSans-Regular.ttf";
export const FONT_NAME = "Noto Sans";
export const DEGRADED_MAX_CHARS = 60;

/** Weights: bold for the repo name, the scores and the archetype pill; regular for the rest. */
const BOLD = 700;
const REGULAR = 400;
export const FOOTER_TEXT = "vibecard.dev";

const RADAR_SIZE = 340;
const RADAR_BOX_W = 470;
const RADAR_BOX_H = 540;
const LABEL_OFFSET = 24;

/** Footer notes on every card: the accuracy caution and the depth note, short versions. */
export const CARD_ACCURACY_NOTE = "Heuristic estimates from public repo data. Scores and origin may be inaccurate.";
export function cardDepthNote(depth: Depth): string {
  return depth === "deep"
    ? "Deep pass, 32 genres. 12 code-level genres scored by an AI model."
    : "Standard pass, 20 genres. A deep pass can move scores up or down.";
}

export { scoreColor };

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
  const core = STANDARD_GENRE_IDS.filter((id) => id !== "chaos-factor");
  if (core.every((id) => notScored.includes(id))) return `${DEGRADED_PREFIX}all genres`;
  const labels = notScored.map((id) => (GENRE_INFO[id]?.label ?? id).toLowerCase());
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

function AxisLabel({ x, y, align, name, score }: { x: number; y: number; align: "left" | "right" | "center"; name: string; score: number | null }) {
  const width = 150;
  const left = align === "center" ? x - width / 2 : align === "right" ? x - width : x;
  const items = align === "center" ? "center" : align === "right" ? "flex-end" : "flex-start";
  return (
    <div style={{ ...col, position: "absolute", left, top: y - 25, width, alignItems: items }}>
      <div style={{ display: "flex", fontSize: 19, fontWeight: REGULAR, color: "#a1a1aa", lineHeight: 1.1 }}>{name}</div>
      <div style={{ display: "flex", fontSize: 27, fontWeight: BOLD, color: score === null ? "#71717a" : "#f4f4f5", lineHeight: 1.1 }}>{score === null ? "n/a" : String(score)}</div>
    </div>
  );
}

function Pill({ text, border, bg, color }: { text: string; border: string; bg: string; color: string }) {
  return (
    <div style={{ display: "flex", fontSize: 26, fontWeight: BOLD, padding: "8px 24px", borderRadius: 999, border: `2px solid ${border}`, backgroundColor: bg, color, marginRight: 14 }}>
      {text}
    </div>
  );
}

/** Origin pill colors: amber for vibe-coded, teal for made by people. */
export function originColors(label: string): { border: string; bg: string; color: string } {
  return label === "Vibe-coded"
    ? { border: "#f59e0b", bg: "rgba(245, 158, 11, 0.16)", color: "#fde68a" }
    : { border: "#14b8a6", bg: "rgba(20, 184, 166, 0.16)", color: "#99f6e4" };
}

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ ...col, marginRight: 44 }}>
      <div style={{ display: "flex", fontSize: 32, fontWeight: BOLD, color: "#ffffff", lineHeight: 1.1 }}>{value}</div>
      <div style={{ display: "flex", fontSize: 17, fontWeight: REGULAR, color: "#a1a1aa", marginTop: 4 }}>{label}</div>
    </div>
  );
}

export const ORIGIN_METER_W = 300;

/**
 * The origin estimate as a meter: a 0-100 track, the fill in the label's color, and a tick
 * at the threshold, so a reader sees how close the call was. Labels carry the meaning.
 */
function OriginMeter({ origin }: { origin: OriginClassification }) {
  const c = originColors(origin.label);
  const fill = Math.max(2, Math.round((origin.confidence / 100) * ORIGIN_METER_W));
  const tick = Math.round((VIBE_THRESHOLD / 100) * ORIGIN_METER_W);
  return (
    <div style={{ ...col, width: ORIGIN_METER_W }}>
      <div style={{ ...row, justifyContent: "space-between", width: ORIGIN_METER_W }}>
        <div style={{ display: "flex", fontSize: 17, fontWeight: REGULAR, color: "#a1a1aa" }}>Origin signal</div>
        <div style={{ display: "flex", fontSize: 17, fontWeight: BOLD, color: "#e4e4e7" }}>{`${origin.confidence} of 100`}</div>
      </div>
      <div style={{ display: "flex", position: "relative", width: ORIGIN_METER_W, height: 10, marginTop: 10, borderRadius: 5, backgroundColor: "rgba(255, 255, 255, 0.10)" }}>
        <div style={{ display: "flex", position: "absolute", left: 0, top: 0, width: fill, height: 10, borderRadius: 5, backgroundColor: c.border }} />
        <div style={{ display: "flex", position: "absolute", left: tick - 1, top: -4, width: 2, height: 18, backgroundColor: "#e4e4e7" }} />
      </div>
      <div style={{ ...row, justifyContent: "space-between", width: ORIGIN_METER_W, marginTop: 6 }}>
        <div style={{ display: "flex", fontSize: 14, fontWeight: REGULAR, color: "#71717a" }}>people</div>
        <div style={{ display: "flex", fontSize: 14, fontWeight: REGULAR, color: "#71717a" }}>AI tools</div>
      </div>
    </div>
  );
}

/** Stars, forks, recent commits, open issues and releases, then the origin meter. */
function StatStrip({ facts, origin }: { facts: CardFacts; origin: OriginClassification | null }) {
  return (
    <div style={{ ...row, width: "100%", justifyContent: "space-between", alignItems: "flex-end", padding: "18px 0", borderTop: "1px solid rgba(255, 255, 255, 0.08)", borderBottom: "1px solid rgba(255, 255, 255, 0.08)" }}>
      <div style={{ ...row, alignItems: "flex-end" }}>
        <StatTile label="stars" value={formatCount(facts.stars)} />
        <StatTile label="forks" value={formatCount(facts.forks)} />
        <StatTile label="commits, 30 days" value={formatCount(facts.commits30)} />
        <StatTile label="open issues" value={formatCount(facts.openIssues)} />
        {facts.releases !== null ? <StatTile label="releases" value={formatCount(facts.releases)} /> : null}
      </div>
      {origin ? <OriginMeter origin={origin} /> : null}
    </div>
  );
}

/** The card element tree. Exported so tests can walk it. */
export function VibeCard({ input }: { input: CardInput }): ReactElement {
  const owner = cardText(input.owner, 40);
  const repo = cardText(input.repo, 30);
  const depth: Depth = input.depth ?? "standard";
  const pillars = pillarScores(input.genres);
  const radarScores = pillars.map((p) => p.score ?? 0);
  const offsetX = (RADAR_BOX_W - RADAR_SIZE) / 2;
  const offsetY = (RADAR_BOX_H - RADAR_SIZE) / 2;
  const center = RADAR_SIZE / 2;
  const notScoredLine = degradedLine(input.notScored ?? []);
  const notScored = new Set(input.notScored ?? []);
  const perColumn = Math.ceil(input.genres.length / 2);
  const columns = [input.genres.slice(0, perColumn), input.genres.slice(perColumn)];
  const dense = input.genres.length > 20;
  const rowH = dense ? 34 : 46;
  const rowFont = dense ? 18 : 21;
  const barH = dense ? 3 : 4;

  return (
    <div
      style={{
        ...col,
        width: CARD_SIZE,
        height: CARD_SIZE,
        padding: "52px 60px 36px 60px",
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
          <div style={{ ...col, marginLeft: 26 }}>
            <div style={{ display: "flex", fontSize: 24, fontWeight: REGULAR, color: "#a1a1aa" }}>{owner}</div>
            <div style={{ display: "flex", fontSize: 50, fontWeight: BOLD, color: "#ffffff", lineHeight: 1.1 }}>{repo}</div>
          </div>
        </div>
        <div style={{ ...col, alignItems: "flex-end" }}>
          <div style={{ display: "flex", fontSize: 100, fontWeight: BOLD, color: input.unavailable ? "#a1a1aa" : scoreColor(input.overall), lineHeight: 1 }}>{String(input.overall)}</div>
          <div style={{ display: "flex", fontSize: 19, fontWeight: REGULAR, color: "#a1a1aa", marginTop: 4 }}>
            {`overall, ${input.genres.length} genres`}
          </div>
        </div>
      </div>

      <div style={{ ...col, width: "100%" }}>
        <div style={{ ...row }}>
          <Pill text={cardText(input.archetype, 30)} border="#7c3aed" bg="rgba(124, 58, 237, 0.22)" color="#ede9fe" />
          {input.origin ? <Pill text={input.origin.label} {...originColors(input.origin.label)} /> : null}
        </div>
        <div style={{ display: "flex", fontSize: 28, fontWeight: REGULAR, color: "#d4d4d8", marginTop: 16 }}>{cardText(input.verdict, 60)}</div>
      </div>

      {input.facts && input.unavailable === false ? <StatStrip facts={input.facts} origin={input.origin} /> : null}

      <div style={{ ...row, width: "100%", alignItems: "flex-start", justifyContent: "space-between" }}>
        <div style={{ display: "flex", position: "relative", width: RADAR_BOX_W, height: RADAR_BOX_H }}>
          <div style={{ display: "flex", position: "absolute", left: offsetX, top: offsetY, width: RADAR_SIZE, height: RADAR_SIZE }}>
            <RadarChart scores={radarScores} size={RADAR_SIZE} />
          </div>
          {pillars.map((p, i) => {
            const pt = radarPoint(i, 100, RADAR_SIZE, pillars.length, LABEL_OFFSET);
            const dx = pt.x - center;
            const align = Math.abs(dx) < 20 ? "center" : dx < 0 ? "right" : "left";
            const dy = align === "center" ? (pt.y < center ? -12 : 14) : 0;
            return <AxisLabel key={p.id} x={offsetX + pt.x} y={offsetY + pt.y + dy} align={align} name={p.label} score={p.score} />;
          })}
        </div>
        <div style={{ ...row, width: 560, alignItems: "flex-start", justifyContent: "space-between", marginTop: dense ? 0 : 10 }}>
          {columns.map((column, ci) => (
            <div key={ci} style={{ ...col, width: 266 }}>
              {column.map((g) => {
                const muted = notScored.has(g.id);
                const color = muted ? "#71717a" : g.id === "chaos-factor" ? "#fbbf24" : scoreColor(g.score);
                return (
                  <div key={g.id} style={{ ...col, justifyContent: "center", height: rowH }}>
                    <div style={{ ...row, justifyContent: "space-between", width: 266 }}>
                      <div style={{ display: "flex", fontSize: rowFont, fontWeight: REGULAR, color: g.id === "chaos-factor" ? "#fbbf24" : "#d4d4d8" }}>{cardText(GENRE_INFO[g.id].short, 16)}</div>
                      <div style={{ display: "flex", fontSize: rowFont + 2, fontWeight: BOLD, color }}>{muted ? "n/a" : String(g.score)}</div>
                    </div>
                    <div style={{ display: "flex", width: 266, height: barH, marginTop: dense ? 3 : 5, borderRadius: 2, backgroundColor: "rgba(255, 255, 255, 0.07)" }}>
                      <div style={{ display: "flex", width: muted ? 0 : Math.max(2, Math.round((g.score / 100) * 266)), height: barH, borderRadius: 2, backgroundColor: color }} />
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      <div style={{ ...col, width: "100%" }}>
        {notScoredLine ? (
          <div style={{ display: "flex", fontSize: 20, fontWeight: REGULAR, color: "#fbbf24", marginBottom: 10 }}>{cardText(notScoredLine, DEGRADED_MAX_CHARS)}</div>
        ) : null}
        <div style={{ ...row, justifyContent: "space-between", width: "100%", alignItems: "flex-end" }}>
          <div style={{ ...col }}>
            <div style={{ display: "flex", fontSize: 18, fontWeight: REGULAR, color: "#a1a1aa" }}>{cardDepthNote(depth)}</div>
            <div style={{ display: "flex", fontSize: 18, fontWeight: REGULAR, color: "#71717a", marginTop: 4 }}>{CARD_ACCURACY_NOTE}</div>
          </div>
          <div style={{ display: "flex", fontSize: 22, fontWeight: REGULAR, color: "#71717a" }}>{FOOTER_TEXT}</div>
        </div>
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
