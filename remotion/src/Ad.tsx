import type { CSSProperties, ReactNode } from "react";
import { AbsoluteFill, Easing, Img, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import card from "../public/generated/card.json";
import { CAPTIONS } from "./captions";

/** Frame numbers of each beat, at 30 frames per second. */
export interface Timeline {
  typeStart: number;
  typeEnd: number;
  enter: number;
  cardStart: number;
  verdictStart: number;
  outroStart: number;
  end: number;
}

/** The 15 second master: 0-2s prompt, 2-5s typing, 5-9s card, 9-12s verdict, 12-15s wordmark. */
export const MASTER: Timeline = { typeStart: 66, typeEnd: 126, enter: 134, cardStart: 150, verdictStart: 270, outroStart: 360, end: 450 };
/** The 6 second README loop: typing, card, verdict. No outro. */
export const LOOP: Timeline = { typeStart: 6, typeEnd: 36, enter: 40, cardStart: 48, verdictStart: 130, outroStart: 9999, end: 180 };

const BG = "#0a0a0f";
const INK = "#f4f4f5";
const INK_2 = "#a1a1aa";
const ACCENT = "#7c3aed";
const CARD_BG = "#0e0e17";
const ease = Easing.out(Easing.cubic);

/** 0 to 1 over [from, from + len] with ease-out, clamped. */
function progress(frame: number, from: number, len: number): number {
  return interpolate(frame, [from, from + len], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });
}

/** Fade plus an 8px rise, the same entrance the site uses. */
function enter(frame: number, from: number, len = 8): CSSProperties {
  const p = progress(frame, from, len);
  return { opacity: p, transform: `translateY(${(1 - p) * 8}px)` };
}

/** A rectangle of the real card image, in card pixels (0 to 1200), drawn at scale k. */
function Slice({ x0, y0, x1, y1, k, style }: { x0: number; y0: number; x1: number; y1: number; k: number; style?: CSSProperties }) {
  return (
    <div style={{ position: "absolute", left: x0 * k, top: y0 * k, width: (x1 - x0) * k, height: (y1 - y0) * k, overflow: "hidden", ...style }}>
      <Img src={staticFile("generated/card.png")} style={{ position: "absolute", left: -x0 * k, top: -y0 * k, width: 1200 * k, height: 1200 * k }} />
    </div>
  );
}

/** The card assembling from slices of the real PNG: header, pills and verdict, numbers, radar, genre rows, footer. */
function AssemblingCard({ size, t, frame }: { size: number; t: Timeline; frame: number }) {
  const k = size / 1200;
  const s = t.cardStart;
  const radar = progress(frame, s + 22, 18); // 600ms
  const rows = progress(frame, s + 26, 30);
  const count = progress(frame, s + 10, 24); // 800ms count-up, no overshoot
  const countFade = 1 - progress(frame, s + 36, 6);
  return (
    <div style={{ position: "relative", width: size, height: size, borderRadius: 24 * k, overflow: "hidden", border: `${Math.max(1, 2 * k)}px solid #27272a`, background: CARD_BG, boxShadow: "0 30px 80px rgba(76, 29, 149, 0.35)", ...enter(frame, s, 8) }}>
      <Slice x0={0} y0={0} x1={1200} y1={200} k={k} style={enter(frame, s + 6)} />
      <Slice x0={0} y0={200} x1={1200} y1={355} k={k} style={enter(frame, s + 12)} />
      <Slice x0={0} y0={355} x1={1200} y1={505} k={k} style={enter(frame, s + 18)} />
      <Slice x0={0} y0={505} x1={560} y1={1085} k={k} style={{ opacity: radar, transform: `scale(${0.6 + 0.4 * radar})`, transformOrigin: "50% 50%" }} />
      <Slice x0={560} y0={505} x1={1200} y1={1085} k={k} style={{ clipPath: `inset(0 0 ${(1 - rows) * 100}% 0)` }} />
      <Slice x0={0} y0={1085} x1={1200} y1={1200} k={k} style={enter(frame, s + 40)} />
      {/* Count-up over the score, then the real pixels show through. */}
      <div style={{ position: "absolute", left: 1015 * k, top: 60 * k, width: 135 * k, height: 92 * k, background: CARD_BG, opacity: countFade * progress(frame, s + 6, 8) }} />
      <div
        style={{
          position: "absolute",
          right: 60 * k,
          top: 52 * k,
          fontFamily: "Noto Sans",
          fontWeight: 700,
          fontSize: 100 * k,
          lineHeight: 1,
          color: card.scoreColor,
          opacity: countFade * progress(frame, s + 6, 8),
        }}
      >
        {Math.round(card.overall * count)}
      </div>
    </div>
  );
}

function Wordmark({ size }: { size: number }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: size * 0.35 }}>
      <svg viewBox="0 0 24 24" width={size * 1.2} height={size * 1.2} aria-hidden="true">
        <polygon points="12,2 21,8 19,19 5,19 3,8" fill={ACCENT} fillOpacity={0.35} stroke="#a78bfa" strokeWidth={1.5} strokeLinejoin="round" />
        <polygon points="12,7 16,10 15,15 9,15 8,10" fill="#c4b5fd" />
      </svg>
      <span style={{ fontFamily: "Noto Sans", fontWeight: 700, fontSize: size, color: INK }}>{CAPTIONS.wordmark}</span>
    </div>
  );
}

/** The input box with the URL being typed, a caret and the button. */
function UrlInput({ width, t, frame }: { width: number; t: Timeline; frame: number }) {
  const h = width * 0.11;
  const typed = Math.floor(interpolate(frame, [t.typeStart, t.typeEnd], [0, CAPTIONS.url.length], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
  const caretOn = frame < t.enter && Math.floor(frame / 15) % 2 === 0;
  const pressed = frame >= t.enter && frame < t.enter + 6;
  const out = 1 - progress(frame, t.cardStart - 8, 8);
  const btnW = width * 0.26;
  return (
    <div style={{ display: "flex", gap: h * 0.25, width, opacity: out, ...(t.typeStart > 30 ? enter(frame, 4, 8) : {}) }}>
      <div style={{ flex: 1, height: h, borderRadius: h * 0.22, border: `2px solid ${frame >= t.typeStart ? "#8b5cf6" : "#3f3f46"}`, background: "rgba(0,0,0,0.4)", display: "flex", alignItems: "center", padding: `0 ${h * 0.3}px`, overflow: "hidden" }}>
        <span style={{ fontFamily: "monospace", fontSize: h * 0.27, color: typed > 0 ? INK : "#71717a", whiteSpace: "nowrap" }}>{typed > 0 ? CAPTIONS.url.slice(0, typed) : "github.com/owner/repo"}</span>
        <span style={{ width: 3, height: h * 0.45, marginLeft: 2, background: caretOn ? INK : "transparent" }} />
      </div>
      <div style={{ width: btnW, height: h, borderRadius: h * 0.22, background: pressed ? "#6d28d9" : ACCENT, transform: `scale(${pressed ? 0.96 : 1})`, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "Noto Sans", fontWeight: 700, fontSize: h * 0.32, color: "#fff" }}>
        {CAPTIONS.button}
      </div>
    </div>
  );
}

/** Burned-in caption: one bold line and an optional second line. */
function Caption({ main, sub, size, align, style }: { main: ReactNode; sub?: ReactNode; size: number; align: "left" | "center"; style?: CSSProperties }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: size * 0.35, textAlign: align, alignItems: align === "center" ? "center" : "flex-start", ...style }}>
      <div style={{ fontFamily: "Noto Sans", fontWeight: 700, fontSize: size, lineHeight: 1.15, color: INK }}>{main}</div>
      {sub ? <div style={{ fontFamily: "Noto Sans", fontWeight: 400, fontSize: size * 0.62, lineHeight: 1.3, color: INK_2 }}>{sub}</div> : null}
    </div>
  );
}

export function Ad({ timeline }: { timeline: Timeline }) {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const t = timeline;
  const wide = width / height > 1.3;
  const tall = height / width > 1.3;
  const capSize = wide ? (width < 1000 ? 34 : 76) : tall ? 68 : 60;
  const cardSize = wide ? height * 0.82 : tall ? width * 0.88 : width * 0.66;
  const inOutro = frame >= t.outroStart;

  // Which caption is on screen.
  let main: ReactNode = CAPTIONS.paste;
  let sub: ReactNode = null;
  let capKey = "paste";
  if (frame >= t.cardStart && frame < t.verdictStart) {
    main = CAPTIONS.scoring;
    capKey = "scoring";
  } else if (frame >= t.verdictStart && inOutro === false) {
    main = card.archetype;
    sub = card.verdict;
    capKey = "verdict";
  }
  const capStart = capKey === "paste" ? 0 : capKey === "scoring" ? t.cardStart : t.verdictStart;
  const capStyle = enter(frame, capStart + 2, 8);

  // In the verdict beat the card moves in on its archetype and verdict.
  const zoom = progress(frame, t.verdictStart, 15);
  const cardScale = 1 + zoom * (wide ? 0.3 : tall ? 0.1 : 0);
  const cardOut = 1 - progress(frame, t.outroStart - 6, 8);
  const showInput = frame < t.cardStart;

  const stage = (
    <div style={{ position: "relative", width: cardSize, height: cardSize, display: "flex", alignItems: "center", justifyContent: "center" }}>
      {showInput ? <UrlInput width={wide ? cardSize : width * 0.86} t={t} frame={frame} /> : null}
      {frame >= t.cardStart && inOutro === false ? (
        <div style={{ position: "absolute", inset: 0, opacity: cardOut, transform: `scale(${cardScale})`, transformOrigin: "20% 18%" }}>
          <AssemblingCard size={cardSize} t={t} frame={frame} />
        </div>
      ) : null}
    </div>
  );

  const caption = <Caption main={main} sub={sub} size={capSize} align={wide ? "left" : "center"} style={capStyle} />;

  return (
    <AbsoluteFill style={{ background: `linear-gradient(160deg, ${BG} 0%, #1a1a2e 100%)`, overflow: "hidden" }}>
      {inOutro ? (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: capSize * 0.8, ...enter(frame, t.outroStart, 10) }}>
          <Wordmark size={wide ? 120 : 110} />
          <Caption main={CAPTIONS.outro} sub={CAPTIONS.site} size={capSize * 0.9} align="center" style={{ maxWidth: width * 0.84 }} />
        </AbsoluteFill>
      ) : wide ? (
        <AbsoluteFill style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: `0 ${width * 0.06}px` }}>
          <div style={{ width: width * 0.36, display: "flex" }}>{caption}</div>
          {stage}
        </AbsoluteFill>
      ) : (
        <AbsoluteFill style={{ flexDirection: "column", alignItems: "center", justifyContent: tall ? "center" : "flex-start", gap: tall ? 90 : 40, padding: tall ? "0 60px" : "70px 60px 0" }}>
          {tall ? <div style={{ minHeight: capSize * 3.2, display: "flex", alignItems: "flex-end" }}>{caption}</div> : null}
          {stage}
          {tall ? null : <div style={{ minHeight: capSize * 2.4, display: "flex", alignItems: "flex-start", marginTop: 20 }}>{caption}</div>}
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
}
