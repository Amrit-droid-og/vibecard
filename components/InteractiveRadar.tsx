"use client";

import { radarPoint, radarRadius } from "./RadarChart";

/** One shape on the radar: a repo's 12 scores. */
export interface RadarSeries {
  name: string;
  scores: number[];
  /** Fill and stroke color. */
  color: string;
}

export interface InteractiveRadarProps {
  /** Axis labels, in axis order starting at 12 o'clock and going clockwise. */
  labels: string[];
  series: RadarSeries[];
  /** Index of the highlighted axis, or null. */
  active: number | null;
  onActive: (index: number | null) => void;
  /** Axis indexes drawn as not scored. */
  muted?: number[];
}

const SIZE = 440;
const PLOT = 300;
const OFFSET = (SIZE - PLOT) / 2;
/** Extra width each side so long labels such as Maintainability are not clipped. */
const PAD_X = 48;

function ring(level: number, count: number): string {
  return Array.from({ length: count }, (_, i) => {
    const p = radarPoint(i, level, PLOT, count);
    return `${p.x + OFFSET},${p.y + OFFSET}`;
  }).join(" ");
}

/**
 * Radar for the web page: same geometry as the card's radar, with text labels and
 * hover or keyboard focus per axis. Each axis label is a focusable button; the parent
 * shows the detail for the active axis.
 */
export function InteractiveRadar({ labels, series, active, onActive, muted = [] }: InteractiveRadarProps) {
  const count = labels.length;
  const c = SIZE / 2;
  const r = radarRadius(PLOT);
  return (
    <svg
      viewBox={`${-PAD_X} 0 ${SIZE + PAD_X * 2} ${SIZE}`}
      className="h-auto w-full max-w-[520px] select-none"
      role="group"
      aria-label="Radar chart of the 12 genre scores"
      onMouseLeave={() => onActive(null)}
    >
      {[25, 50, 75, 100].map((level) => (
        <polygon key={level} points={ring(level, count)} fill="none" stroke="#ffffff" strokeOpacity={level === 100 ? 0.22 : 0.08} />
      ))}
      {labels.map((_, i) => {
        const p = radarPoint(i, 100, PLOT, count);
        return (
          <line
            key={`axis-${i}`}
            x1={c}
            y1={c}
            x2={p.x + OFFSET}
            y2={p.y + OFFSET}
            stroke={active === i ? "#c4b5fd" : "#ffffff"}
            strokeOpacity={active === i ? 0.7 : 0.08}
            strokeWidth={active === i ? 1.5 : 1}
            pathLength={1}
            className="radar-axis"
            style={{ animationDelay: `${i * 40}ms` }}
          />
        );
      })}
      {series.map((s, si) => {
        const pts = s.scores.map((v, i) => radarPoint(i, v, PLOT, count));
        return (
          <g key={s.name}>
            <polygon
              points={pts.map((p) => `${p.x + OFFSET},${p.y + OFFSET}`).join(" ")}
              fill={s.color}
              fillOpacity={series.length > 1 ? 0.22 : 0.4}
              stroke={s.color}
              strokeWidth={2}
              strokeLinejoin="round"
              className="radar-shape"
            />
            {pts.map((p, i) => (
              <circle
                key={i}
                cx={p.x + OFFSET}
                cy={p.y + OFFSET}
                r={active === i ? 5 : 3}
                fill={muted.includes(i) ? "#71717a" : s.color}
                stroke="#0a0a0f"
                strokeWidth={1.5}
                className="radar-dot"
              />
            ))}
          </g>
        );
      })}
      {labels.map((label, i) => {
        // Invisible wedge so hovering anywhere near an axis selects it.
        const a = radarPoint(i - 0.5, 100, PLOT, count, 70);
        const b = radarPoint(i + 0.5, 100, PLOT, count, 70);
        const t = radarPoint(i, 100, PLOT, count, 26);
        const x = t.x + OFFSET;
        const anchor = Math.abs(x - c) < 8 ? "middle" : x > c ? "start" : "end";
        const isActive = active === i;
        return (
          <g
            key={label}
            role="button"
            tabIndex={0}
            aria-label={label}
            aria-pressed={isActive}
            onMouseEnter={() => onActive(i)}
            onFocus={() => onActive(i)}
            onBlur={() => onActive(null)}
            onClick={() => onActive(i)}
            className="cursor-pointer outline-none"
          >
            <polygon points={`${c},${c} ${a.x + OFFSET},${a.y + OFFSET} ${b.x + OFFSET},${b.y + OFFSET}`} fill="transparent" />
            <text
              x={x}
              y={t.y + OFFSET}
              textAnchor={anchor}
              dominantBaseline="middle"
              fontSize={13}
              fontWeight={isActive ? 600 : 500}
              fill={isActive ? "#ffffff" : muted.includes(i) ? "#71717a" : "#a1a1aa"}
              className="radar-label"
            >
              {label}
            </text>
          </g>
        );
      })}
      <circle cx={c} cy={c} r={r * 0.02 + 1} fill="#ffffff" fillOpacity={0.3} />
    </svg>
  );
}

export default InteractiveRadar;
