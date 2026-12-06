/**
 * Server-rendered SVG charts for the analysis dashboard. No client JavaScript: hover uses
 * the SVG title element, and every chart has a table view beside or below it, so no value
 * is reachable only by pointer. Palette: the validated dark categorical steps, a blue and
 * red diverging pair for added and deleted lines, and the amber and teal origin colors.
 */

import type { ReactNode } from "react";
import type { Share } from "@/lib/dashboard";

export const SERIES = ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#71717a"] as const;
export const ADDED = "#338ced";
export const DELETED = "#eb6263";
export const TOWARD_AI = "#f59e0b";
export const TOWARD_PEOPLE = "#14b8a6";
const GRID = "#303030";
const AXIS = "#474747";
const INK_2 = "#9c9c9c";

export function ChartCard({ title, note, children, id }: { title: string; note?: string; children: ReactNode; id?: string }) {
  return (
    <section id={id} className="flex min-w-0 flex-col gap-4 rounded-2xl border border-white/5 bg-[#0d0d16] p-5" aria-labelledby={id ? `${id}-title` : undefined}>
      <div className="flex flex-col gap-1">
        <h2 id={id ? `${id}-title` : undefined} className="text-sm font-medium text-zinc-100">
          {title}
        </h2>
        {note ? <p className="text-xs text-zinc-400">{note}</p> : null}
      </div>
      {children}
    </section>
  );
}

export function StatTile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-xl border border-white/5 bg-[#0d0d16] px-4 py-3" title={hint}>
      <span className="text-2xl font-semibold text-white">{value}</span>
      <span className="text-xs text-zinc-400">{label}</span>
    </div>
  );
}

/** The table twin of a chart, collapsed by default. */
export function TableView({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <details className="rounded-lg border border-white/5 bg-black/20 text-xs">
      <summary className="cursor-pointer px-3 py-2 text-zinc-400 hover:text-zinc-300">Table view</summary>
      <div className="overflow-x-auto px-3 pb-3">
        <table className="w-full border-collapse">
          <thead>
            <tr className="text-left text-zinc-400">
              {head.map((h, i) => (
                <th key={h} scope="col" className={`py-1.5 font-normal ${i > 0 ? "text-right" : ""}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, ri) => (
              <tr key={ri} className="border-t border-white/5 text-zinc-300">
                {r.map((c, ci) => (
                  <td key={ci} className={`py-1.5 ${ci > 0 ? "text-right tabular-nums" : ""}`}>
                    {c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

/**
 * Ranked horizontal bars, one series (one color). Values are direct-labeled at the bar end
 * because each bar is its own category; there is no legend for a single series.
 */
export function BarList({ items, format = (v) => String(v), color = SERIES[0], max }: { items: Share[]; format?: (v: number) => string; color?: string; max?: number }) {
  const top = max ?? Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="flex flex-col gap-2">
      {items.map((i) => (
        <li key={i.name} className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 text-xs" title={`${i.name}: ${format(i.value)}`}>
          <span className="truncate text-zinc-300">{i.name}</span>
          <span className="h-2 rounded-full bg-white/5">
            <span className="block h-2 rounded-full" style={{ width: `${Math.max(1, (i.value / top) * 100)}%`, backgroundColor: i.name === "Other" ? SERIES[6] : color }} />
          </span>
          <span className="tabular-nums text-zinc-400">{format(i.value)}</span>
        </li>
      ))}
    </ul>
  );
}

/** Part to whole in one tall bar with a 2px gap between segments and a legend below. */
export function SegmentedBar({ items, unit = "%" }: { items: Share[]; unit?: string }) {
  const total = items.reduce((a, b) => a + b.value, 0) || 1;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex h-6 w-full gap-[2px] overflow-hidden rounded-md" role="img" aria-label={items.map((i) => `${i.name} ${i.value}${unit}`).join(", ")}>
        {items.map((i, idx) => (
          <span key={i.name} className="h-6" style={{ width: `${(i.value / total) * 100}%`, backgroundColor: i.name === "Other" ? SERIES[6] : SERIES[idx % 6] }} title={`${i.name}: ${i.value}${unit}`} />
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
        {items.map((i, idx) => (
          <li key={i.name} className="flex items-center gap-1.5 text-zinc-300">
            <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: i.name === "Other" ? SERIES[6] : SERIES[idx % 6] }} aria-hidden="true" />
            {i.name} <span className="tabular-nums text-zinc-400">{i.value}{unit}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const W = 640;

function dayAxis(days: string[]): { x: (d: string) => number; ticks: { x: number; label: string }[]; span: number } {
  const t = days.map((d) => Date.parse(d));
  const lo = Math.min(...t);
  const hi = Math.max(...t);
  const span = Math.max(1, hi - lo);
  const x = (d: string) => 32 + ((Date.parse(d) - lo) / span) * (W - 48);
  const ticks = [lo, lo + span / 2, hi].map((v) => ({ x: 32 + ((v - lo) / span) * (W - 48), label: new Date(v).toISOString().slice(0, 10) }));
  return { x, ticks, span };
}

/**
 * Lines added (up, blue) and deleted (down, red) per commit, oldest first, on one shared
 * axis around a zero baseline. Two series, so a legend is always shown.
 */
export function CommitSizeChart({ bars }: { bars: { day: string; subject: string; author: string; additions: number; deletions: number }[] }) {
  const H = 200;
  const mid = 100;
  const peak = Math.max(1, ...bars.map((b) => Math.max(b.additions, b.deletions)));
  const scale = (v: number) => (Math.sqrt(v) / Math.sqrt(peak)) * (mid - 12);
  const slot = (W - 48) / Math.max(1, bars.length);
  const bw = Math.max(2, Math.min(14, slot - 2));
  return (
    <div className="flex flex-col gap-2">
      <Legend items={[["Lines added", ADDED], ["Lines deleted", DELETED]]} />
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`Lines added and deleted in the last ${bars.length} commits`}>
        <line x1={32} x2={W - 16} y1={mid} y2={mid} stroke={AXIS} strokeWidth={1} />
        <text x={28} y={16} textAnchor="end" fontSize={10} fill={INK_2}>{peak >= 1000 ? `${Math.round(peak / 100) / 10}k` : peak}</text>
        <text x={28} y={mid + 4} textAnchor="end" fontSize={10} fill={INK_2}>0</text>
        {bars.map((b, i) => {
          const x = 32 + i * slot + (slot - bw) / 2;
          const up = scale(b.additions);
          const down = scale(b.deletions);
          return (
            <g key={i}>
              <title>{`${b.day} ${b.author}: +${b.additions} / -${b.deletions}. ${b.subject}`}</title>
              <rect x={x - 1} y={0} width={bw + 2} height={H} fill="transparent" />
              {up > 0 ? <rect x={x} y={mid - 1 - up} width={bw} height={up} rx={Math.min(2, bw / 2)} fill={ADDED} /> : null}
              {down > 0 ? <rect x={x} y={mid + 1} width={bw} height={down} rx={Math.min(2, bw / 2)} fill={DELETED} /> : null}
            </g>
          );
        })}
      </svg>
      <p className="text-xs text-zinc-400">Bar height uses a square root scale so small commits stay visible. Oldest on the left.</p>
    </div>
  );
}

/** Commits per day as columns on a date axis. One series. */
export function ActivityChart({ days }: { days: { day: string; commits: number }[] }) {
  const H = 150;
  const base = H - 24;
  const peak = Math.max(1, ...days.map((d) => d.commits));
  const axis = dayAxis(days.map((d) => d.day));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`Commits per day across ${days.length} active days`}>
      <line x1={32} x2={W - 16} y1={base} y2={base} stroke={AXIS} strokeWidth={1} />
      <line x1={32} x2={W - 16} y1={12} y2={12} stroke={GRID} strokeWidth={1} />
      <text x={28} y={16} textAnchor="end" fontSize={10} fill={INK_2}>{peak}</text>
      {days.map((d) => {
        const h = (d.commits / peak) * (base - 14);
        const x = axis.x(d.day);
        return (
          <g key={d.day}>
            <title>{`${d.day}: ${d.commits} commit${d.commits === 1 ? "" : "s"}`}</title>
            <rect x={x - 6} y={8} width={12} height={base - 8} fill="transparent" />
            <rect x={x - 3} y={base - h} width={6} height={h} rx={2} fill={SERIES[0]} />
          </g>
        );
      })}
      {axis.ticks.map((t, i) => (
        <text key={i} x={t.x} y={H - 6} textAnchor={i === 0 ? "start" : i === 2 ? "end" : "middle"} fontSize={10} fill={INK_2}>{t.label}</text>
      ))}
    </svg>
  );
}

/** Releases as markers on a date axis; prereleases hollow. */
export function ReleaseTimeline({ releases }: { releases: { tag: string; day: string; prerelease: boolean }[] }) {
  const H = 56;
  const axis = dayAxis(releases.map((r) => r.day));
  return (
    <div className="flex flex-col gap-2">
      <Legend items={[["Release", SERIES[2]], ["Prerelease (hollow)", SERIES[2]]]} />
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`${releases.length} releases on a timeline`}>
        <line x1={32} x2={W - 16} y1={28} y2={28} stroke={AXIS} strokeWidth={1} />
        {releases.map((r) => (
          <g key={r.tag + r.day}>
            <title>{`${r.tag}, ${r.day}${r.prerelease ? ", prerelease" : ""}`}</title>
            <circle cx={axis.x(r.day)} cy={28} r={12} fill="transparent" />
            <circle cx={axis.x(r.day)} cy={28} r={5} fill={r.prerelease ? "#0d0d16" : SERIES[2]} stroke={r.prerelease ? SERIES[2] : "#0d0d16"} strokeWidth={2} />
          </g>
        ))}
      </svg>
      <div className="flex justify-between px-[5%] text-xs tabular-nums text-zinc-400" aria-hidden="true">
        {axis.ticks.map((t, i) => (
          <span key={i}>{t.label}</span>
        ))}
      </div>
    </div>
  );
}

/** Origin signals as diverging bars around zero: toward AI tools right, toward people left. */
export function OriginBreakdownChart({ signals }: { signals: { label: string; points: number }[] }) {
  const peak = Math.max(10, ...signals.map((s) => Math.abs(s.points)));
  const sorted = [...signals].sort((a, b) => b.points - a.points);
  return (
    <div className="flex flex-col gap-2">
      <Legend items={[["Points toward people", TOWARD_PEOPLE], ["Points toward AI tools", TOWARD_AI]]} />
      <ul className="flex flex-col gap-1.5">
        {sorted.map((s) => (
          <li key={s.label} className="grid grid-cols-[1fr_1fr] items-center text-xs" title={`${s.label}: ${s.points > 0 ? "+" : ""}${s.points}`}>
            <span className="flex justify-end border-r border-white/20 pr-0.5">
              {s.points < 0 ? <span className="h-2.5 rounded-l-sm" style={{ width: `${(Math.abs(s.points) / peak) * 100}%`, backgroundColor: TOWARD_PEOPLE }} /> : null}
            </span>
            <span className="flex pl-0.5">
              {s.points > 0 ? <span className="h-2.5 rounded-r-sm" style={{ width: `${(s.points / peak) * 100}%`, backgroundColor: TOWARD_AI }} /> : null}
            </span>
            <span className="col-span-2 mt-0.5 flex justify-between gap-3 text-zinc-400">
              <span>{s.label}</span>
              <span className="tabular-nums text-zinc-300">{s.points > 0 ? `+${s.points}` : s.points}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Legend({ items }: { items: [string, string][] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-400">
      {items.map(([label, color]) => (
        <li key={label} className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: label.includes("hollow") ? "transparent" : color, border: `2px solid ${color}` }} aria-hidden="true" />
          {label}
        </li>
      ))}
    </ul>
  );
}

/** A present or missing file, with an icon and a label so the state never rests on color. */
export function HealthItem({ label, present }: { label: string; present: boolean }) {
  return (
    <li className="flex items-center gap-2 text-sm">
      <svg viewBox="0 0 20 20" width={16} height={16} fill="none" stroke={present ? "#0aac23" : "#dc3c3d"} strokeWidth={2} strokeLinecap="round" aria-hidden="true">
        <path d={present ? "M4 10.5l4 4 8-9" : "M5 5l10 10M15 5L5 15"} />
      </svg>
      <span className={present ? "text-zinc-200" : "text-zinc-400"}>{label}</span>
      <span className="sr-only">{present ? "present" : "missing"}</span>
    </li>
  );
}
