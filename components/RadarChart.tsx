/**
 * Plain SVG radar with one axis per score. No hooks and no browser APIs, so the same
 * component renders in the page and inside the Satori card. Text labels are not drawn
 * here: Satori cannot rasterize SVG text, so callers place labels with radarPoint().
 */

export const RADAR_FILL = "#7c3aed";

export interface RadarChartProps {
  /** Scores 0-100, one per axis, in axis order starting at 12 o'clock and going clockwise. */
  scores: number[];
  /** Width and height in pixels. */
  size: number;
  /** Indexes of axes drawn with the accent stroke instead of the default. */
  highlight?: number[];
}

/** Padding between the outer ring and the SVG edge. */
const EDGE = 8;

export function radarRadius(size: number): number {
  return size / 2 - EDGE;
}

/** Point for axis i at value (0-100), optionally pushed out by extra pixels; origin is the SVG's top left. */
export function radarPoint(i: number, value: number, size: number, count: number, extra = 0): { x: number; y: number } {
  const angle = -Math.PI / 2 + (2 * Math.PI * i) / count;
  const r = (radarRadius(size) * Math.min(100, Math.max(0, value))) / 100 + extra;
  const x = size / 2 + r * Math.cos(angle);
  const y = size / 2 + r * Math.sin(angle);
  return { x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 };
}

function ring(level: number, size: number, count: number): string {
  const pts: string[] = [];
  for (let i = 0; i < count; i++) {
    const p = radarPoint(i, level, size, count);
    pts.push(`${p.x},${p.y}`);
  }
  return pts.join(" ");
}

export function RadarChart({ scores, size, highlight = [] }: RadarChartProps) {
  const count = scores.length;
  const center = size / 2;
  const shape = scores.map((s, i) => radarPoint(i, s, size, count));
  const shapePoints = shape.map((p) => `${p.x},${p.y}`).join(" ");
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Radar chart of genre scores">
      {[25, 50, 75, 100].map((level) => (
        <polygon key={level} points={ring(level, size, count)} fill="none" stroke="#ffffff" strokeOpacity={level === 100 ? 0.28 : 0.12} strokeWidth={level === 100 ? 2 : 1.5} />
      ))}
      {scores.map((_, i) => {
        const p = radarPoint(i, 100, size, count);
        return <line key={`axis-${i}`} x1={center} y1={center} x2={p.x} y2={p.y} stroke="#ffffff" strokeOpacity={0.12} strokeWidth={1.5} />;
      })}
      <polygon points={shapePoints} fill={RADAR_FILL} fillOpacity={0.55} stroke="#a78bfa" strokeWidth={3} strokeLinejoin="round" />
      {shape.map((p, i) => (
        <circle key={`dot-${i}`} cx={p.x} cy={p.y} r={5} fill={highlight.includes(i) ? "#f59e0b" : "#c4b5fd"} />
      ))}
    </svg>
  );
}

export default RadarChart;
