"use client";

import Link from "next/link";
import { useState } from "react";
import { type Comparison, formatDelta, gapLine, topGaps } from "@/lib/compare";
import { pillarScores } from "@/lib/genres";
import { ORIGIN_STYLE, scoreColor } from "@/lib/score-color";
import { permalinkPath } from "@/lib/share";
import type { ScoreResult } from "@/lib/types";
import { InteractiveRadar } from "./InteractiveRadar";

export const COLOR_A = "#8b5cf6";
export const COLOR_B = "#2dd4bf";

function Side({ r, color, tag }: { r: ScoreResult; color: string; tag: string }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2 rounded-2xl border border-white/5 bg-white/[0.02] p-5">
      <div className="flex items-center gap-2 text-xs text-zinc-400">
        <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} aria-hidden="true" />
        {tag}
      </div>
      <Link href={permalinkPath(r.owner, r.repo)} prefetch={false} className="truncate font-mono text-sm text-zinc-200 hover:text-white">
        {r.fullName}
      </Link>
      <div className="flex items-baseline gap-1">
        <span className="text-5xl font-semibold tabular-nums tracking-tight" style={{ color: r.unavailable ? "#a1a1aa" : scoreColor(r.overall) }}>
          {r.overall}
        </span>
        <span className="text-zinc-400">/100</span>
      </div>
      <p className="text-base font-medium text-white">{r.archetype}</p>
      <p className="text-sm text-zinc-400">{r.verdict}</p>
      {r.origin ? (
        <div className="flex flex-col gap-1">
          <span className={`self-start rounded-full border px-2.5 py-0.5 text-xs font-medium ${ORIGIN_STYLE[r.origin.label]}`}>{r.origin.label}</span>
          <span className="text-xs text-zinc-400">{r.origin.reason}</span>
        </div>
      ) : null}
      {r.tips.length > 0 ? (
        <div className="mt-2 flex flex-col gap-1 border-t border-white/5 pt-3">
          <span className="text-xs text-zinc-400">Top improvements</span>
          {r.tips.slice(0, 3).map((t) => (
            <span key={t.genre} className="text-xs text-zinc-300">
              {t.label} at {t.score}, about <span className="text-emerald-300">+{t.overallGain} overall</span>
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function deltaColor(delta: number, neutral: boolean): string {
  if (neutral || delta === 0) return "#a1a1aa";
  return delta > 0 ? COLOR_B : COLOR_A;
}

/** Overlay radar and per-genre deltas for two cards computed on the server. */
export function CompareView({ a, b, comparison, summary }: { a: ScoreResult; b: ScoreResult; comparison: Comparison; summary: string }) {
  const [active, setActive] = useState<number | null>(null);
  const [pillar, setPillar] = useState<number | null>(null);
  const row = active === null ? null : comparison.rows[active];
  const pa = pillarScores(a.genres);
  const pb = pillarScores(b.genres);
  const activePillar = pillar === null ? null : { label: pa[pillar].label, a: pa[pillar].score, b: pb[pillar].score };
  const gaps = topGaps(comparison);
  return (
    <div className="fade-in flex flex-col gap-8">
      <div className="flex flex-col gap-4 sm:flex-row">
        <Side r={a} color={COLOR_A} tag="Repo A" />
        <Side r={b} color={COLOR_B} tag="Repo B" />
      </div>
      <p className="text-sm text-zinc-300">{summary}</p>
      {gaps.length > 0 ? (
        <ul className="flex flex-wrap gap-2 text-xs" aria-label="Widest gaps">
          {gaps.map((g) => (
            <li key={g.id} className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-zinc-300">
              {gapLine(a, b, g)}
            </li>
          ))}
        </ul>
      ) : null}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-white/5 bg-white/[0.02] p-4 lg:sticky lg:top-6 lg:self-start">
          <InteractiveRadar
            labels={pa.map((p) => p.label)}
            series={[
              { name: a.fullName, scores: pa.map((p) => p.score ?? 0), color: COLOR_A },
              { name: b.fullName, scores: pb.map((p) => p.score ?? 0), color: COLOR_B },
            ]}
            active={pillar}
            onActive={setPillar}
          />
          <div className="flex min-h-[64px] w-full flex-col items-center justify-center gap-1 text-center text-xs" aria-live="polite">
            {activePillar ? (
              <p className="text-sm text-zinc-200">
                {activePillar.label} pillar: <span style={{ color: COLOR_A }}>{activePillar.a ?? "n/a"}</span> and{" "}
                <span style={{ color: COLOR_B }}>{activePillar.b ?? "n/a"}</span>
              </p>
            ) : row ? (
              <>
                <p className="text-sm text-zinc-200">
                  {row.label}: <span style={{ color: COLOR_A }}>{row.a}</span> and <span style={{ color: COLOR_B }}>{row.b}</span>
                </p>
                <p className="text-zinc-400">
                  <span style={{ color: COLOR_A }}>A</span> {row.evidenceA}
                </p>
                <p className="text-zinc-400">
                  <span style={{ color: COLOR_B }}>B</span> {row.evidenceB}
                </p>
              </>
            ) : (
              <p className="text-zinc-400">Six pillars, each the mean of its genres. Point at a row to compare the evidence.</p>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm" onMouseLeave={() => setActive(null)}>
            <caption className="sr-only">Genre scores for {a.fullName} and {b.fullName}, with the difference</caption>
            <thead>
              <tr className="text-left text-xs text-zinc-400">
                <th scope="col" className="py-2 pr-3 font-normal">Genre</th>
                <th scope="col" className="px-2 py-2 text-right font-normal" style={{ color: COLOR_A }}>A</th>
                <th scope="col" className="px-2 py-2 text-right font-normal" style={{ color: COLOR_B }}>B</th>
                <th scope="col" className="py-2 pl-2 text-right font-normal">B minus A</th>
              </tr>
            </thead>
            <tbody>
              {comparison.rows.map((r, i) => (
                <tr
                  key={r.id}
                  tabIndex={0}
                  onMouseEnter={() => setActive(i)}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive(null)}
                  className={`border-t border-white/5 align-top outline-none ${active === i ? "bg-white/[0.05]" : ""}`}
                >
                  <th scope="row" className="py-3 pr-3 text-left font-normal">
                    <span className="block text-zinc-200">
                      {r.label}
                      {r.neutral ? <span className="ml-2 text-xs text-zinc-400">not part of overall</span> : null}
                    </span>
                    <span className="mt-1 block text-xs text-zinc-400">
                      <span style={{ color: COLOR_A }}>A</span> {r.evidenceA}
                    </span>
                    <span className="block text-xs text-zinc-400">
                      <span style={{ color: COLOR_B }}>B</span> {r.evidenceB}
                    </span>
                  </th>
                  <td className="px-2 py-3 text-right tabular-nums text-zinc-200">
                    {r.a}
                    {r.notScoredA ? <span className="block text-[10px] text-amber-400">not scored</span> : null}
                  </td>
                  <td className="px-2 py-3 text-right tabular-nums text-zinc-200">
                    {r.b}
                    {r.notScoredB ? <span className="block text-[10px] text-amber-400">not scored</span> : null}
                  </td>
                  <td className="py-3 pl-2 text-right font-semibold tabular-nums" style={{ color: deltaColor(r.delta, r.neutral) }}>
                    {formatDelta(r.delta)}
                  </td>
                </tr>
              ))}
              <tr className="border-t border-white/10">
                <th scope="row" className="py-3 pr-3 text-left font-medium text-zinc-100">Overall</th>
                <td className="px-2 py-3 text-right font-medium tabular-nums">{a.overall}</td>
                <td className="px-2 py-3 text-right font-medium tabular-nums">{b.overall}</td>
                <td className="py-3 pl-2 text-right font-semibold tabular-nums" style={{ color: deltaColor(comparison.overallDelta, false) }}>
                  {formatDelta(comparison.overallDelta)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default CompareView;
