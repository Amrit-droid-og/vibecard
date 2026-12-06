"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { MESSAGES } from "@/lib/errors";
import { DEEP_GENRE_IDS, GENRE_INFO, PILLARS, pillarScores } from "@/lib/genres";
import { ORIGIN_STYLE, scoreColor } from "@/lib/score-color";
import { analysisPath, badgeMarkdown, badgePath, cardAltText, comparePath, permalinkPath } from "@/lib/share";
import type { GenreScore, ScoreResult } from "@/lib/types";
import { DeepPassPanel } from "./DeepPassPanel";
import { CountUp } from "./CountUp";
import { InteractiveRadar } from "./InteractiveRadar";
import { AnalysisNotes, ExportPanel, TipsPanel, useCopy, useOrigin } from "./ReportPanels";

export interface VibeCardPreviewProps {
  owner: string;
  repo: string;
  /** Standard-pass scores computed on the server (permalink page) or returned to the form; null on error. */
  result: ScoreResult | null;
  /** Image path built on the server: /api/card?repo=owner/name&v=<hash>. */
  imageSrc: string;
  /** Plain error to show in place of the report. */
  error?: string | null;
}

/** Short notes for genres whose scale needs one. */
export const GENRE_NOTES: Record<string, string> = {
  "abandonment-risk": "100 means low risk",
  "chaos-factor": "not part of overall",
};

function CardImage({ src, alt, label }: { src: string; alt: string; label: string }) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);
  useEffect(() => {
    // The image may finish loading before hydration attaches onLoad.
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) setLoaded(true);
  }, []);
  return (
    <div className="card-in relative aspect-square w-full overflow-hidden rounded-2xl border border-white/10 bg-zinc-950/60 shadow-2xl shadow-violet-950/40">
      {loaded === false && failed === false && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
          <div className="shimmer absolute inset-0" />
          <p className="relative text-sm text-zinc-400">Rendering the 1200x1200 card for {label}.</p>
        </div>
      )}
      {failed && (
        <div className="absolute inset-0 flex items-center justify-center">
          <p className="text-sm text-red-400">{MESSAGES.render}</p>
        </div>
      )}
      <img
        ref={imgRef}
        src={src}
        width={1200}
        height={1200}
        alt={alt}
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        className={`h-full w-full transition-opacity duration-200 ease-out motion-reduce:transition-none ${loaded ? "opacity-100" : "opacity-0"}`}
      />
    </div>
  );
}

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 20 20" width={16} height={16} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

const ICONS = {
  download: "M10 3v10m0 0l-4-4m4 4l4-4M4 16h12",
  link: "M8.5 11.5a3 3 0 004.2 0l2.6-2.6a3 3 0 00-4.2-4.2l-.9.9M11.5 8.5a3 3 0 00-4.2 0l-2.6 2.6a3 3 0 004.2 4.2l.9-.9",
  badge: "M3 7h14v6H3zM8 7v6",
  compare: "M7 4v12M13 4v12M4 8l3-4 3 4M10 12l3 4 3-4",
  check: "M4 10.5l4 4 8-9",
  lock: "M6 9V7a4 4 0 018 0v2M5 9h10v8H5z",
  chart: "M3 17h14M6 14V9M10 14V5M14 14v-3",
};

const actionClass =
  "flex h-10 items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 text-sm font-medium text-zinc-200 transition-colors hover:border-violet-400/60 hover:bg-white/[0.06] focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:outline-none";

/** Download, permalink, badge and compare actions. */
function ShareActions({ owner, repo, imageSrc, deep }: { owner: string; repo: string; imageSrc: string; deep: boolean }) {
  const origin = useOrigin();
  const [copied, copy] = useCopy();
  const permalink = `${origin}${permalinkPath(owner, repo)}`;
  const snippet = badgeMarkdown(origin, owner, repo);
  const originSnippet = badgeMarkdown(origin, owner, repo, "origin");
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2">
        <a
          href={imageSrc}
          download={`${owner}-${repo}-vibecard${deep ? "-deep" : ""}.png`}
          className="col-span-2 flex h-11 items-center justify-center gap-2 rounded-lg bg-violet-600 text-sm font-medium text-white transition-colors hover:bg-violet-500 focus-visible:ring-2 focus-visible:ring-violet-300 focus-visible:outline-none"
        >
          <Icon d={ICONS.download} />
          {deep ? "Download 32-genre PNG" : "Download PNG"}
        </a>
        <button type="button" onClick={() => copy("link", permalink)} className={actionClass}>
          <Icon d={copied === "link" ? ICONS.check : ICONS.link} />
          {copied === "link" ? "Link copied" : "Copy link"}
        </button>
        <button type="button" onClick={() => copy("badge", snippet)} className={actionClass}>
          <Icon d={copied === "badge" ? ICONS.check : ICONS.badge} />
          {copied === "badge" ? "Badge copied" : "Copy badge"}
        </button>
        <Link href={analysisPath(owner, repo)} prefetch={false} className={actionClass}>
          <Icon d={ICONS.chart} />
          Full analysis
        </Link>
        <Link href={comparePath(`${owner}/${repo}`)} prefetch={false} className={actionClass}>
          <Icon d={ICONS.compare} />
          Compare
        </Link>
      </div>
      <div className="flex flex-col gap-2 rounded-lg border border-white/5 bg-black/20 p-3">
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-zinc-400">README badge</span>
          <img src={badgePath(owner, repo)} alt={`VibeCard badge for ${owner}/${repo}`} height={20} className="h-5 w-auto" />
        </div>
        <code className="block truncate font-mono text-[11px] text-zinc-400" title={snippet}>
          {snippet}
        </code>
        <div className="mt-1 flex items-center justify-between gap-3 border-t border-white/5 pt-2">
          <img src={badgePath(owner, repo, null, "origin")} alt={`VibeCard origin badge for ${owner}/${repo}`} height={20} className="h-5 w-auto" />
          <button type="button" onClick={() => copy("origin-badge", originSnippet)} className="text-xs text-zinc-400 underline underline-offset-4 hover:text-zinc-200">
            {copied === "origin-badge" ? "Origin badge copied" : "Copy origin badge"}
          </button>
        </div>
      </div>
    </div>
  );
}

function GenreRow({ g, notScored, highlighted, onEnter }: { g: GenreScore; notScored: boolean; highlighted: boolean; onEnter: () => void }) {
  const color = notScored ? "#71717a" : g.id === "chaos-factor" ? "#fbbf24" : scoreColor(g.score);
  return (
    <li>
      <div
        tabIndex={0}
        onMouseEnter={onEnter}
        onFocus={onEnter}
        className={`flex flex-col gap-1.5 rounded-md px-2 py-2 outline-none transition-colors focus-visible:ring-1 focus-visible:ring-violet-400 ${highlighted ? "bg-white/[0.05]" : "hover:bg-white/[0.03]"}`}
      >
        <span className="flex items-baseline justify-between gap-3 text-sm">
          <span className="text-zinc-200">
            {g.label}
            {g.pass === "deep" ? <span className="ml-2 rounded border border-violet-400/30 px-1 text-[10px] text-violet-300">deep</span> : null}
            {notScored ? (
              <span className="ml-2 text-xs text-amber-400">not scored</span>
            ) : GENRE_NOTES[g.id] ? (
              <span className="ml-2 text-xs text-zinc-400">{GENRE_NOTES[g.id]}</span>
            ) : null}
          </span>
          <span className="font-semibold tabular-nums" style={{ color }}>
            {g.score}
          </span>
        </span>
        <span className="block h-1 w-full overflow-hidden rounded-full bg-white/5">
          <span className="bar block h-1 rounded-full" style={{ width: `${g.score}%`, backgroundColor: color }} />
        </span>
        <span className="text-xs leading-snug text-zinc-400">{g.evidence}</span>
      </div>
    </li>
  );
}

function LockedRow({ id }: { id: (typeof DEEP_GENRE_IDS)[number] }) {
  const info = GENRE_INFO[id];
  return (
    <li className="flex items-start justify-between gap-3 rounded-md px-2 py-2 text-sm opacity-60" title={info.reads}>
      <span className="flex flex-col gap-0.5">
        <span className="text-zinc-400">{info.label}</span>
        <span className="text-xs text-zinc-400">{info.reads}</span>
      </span>
      <span className="flex shrink-0 items-center gap-1 text-xs text-zinc-400">
        <Icon d={ICONS.lock} />
        deep pass
      </span>
    </li>
  );
}

/** Every genre grouped by pillar; in the standard pass the 12 deep genres show as locked rows. */
function GenreBreakdown({ result, active, onActive }: { result: ScoreResult; active: number | null; onActive: (i: number | null) => void }) {
  const pillars = pillarScores(result.genres);
  return (
    <div className="flex flex-col gap-4" onMouseLeave={() => onActive(null)}>
      {PILLARS.map((p, pi) => {
        const members = result.genres.filter((g) => g.pillar === p.id);
        const locked = result.depth === "standard" ? DEEP_GENRE_IDS.filter((id) => GENRE_INFO[id].pillar === p.id) : [];
        const score = pillars[pi].score;
        return (
          <section key={p.id} aria-labelledby={`pillar-${p.id}`} className={`rounded-xl border p-2 transition-colors ${active === pi ? "border-violet-400/30 bg-violet-500/[0.04]" : "border-white/5"}`}>
            <h4 id={`pillar-${p.id}`} className="flex items-baseline justify-between px-2 pt-1 pb-1.5 text-xs font-medium tracking-wide text-zinc-400 uppercase">
              <span>{p.label}</span>
              <span className="tabular-nums" style={{ color: score === null ? "#71717a" : scoreColor(score) }}>
                {score ?? "n/a"}
              </span>
            </h4>
            <ol className="flex flex-col">
              {members.map((g) => (
                <GenreRow key={g.id} g={g} notScored={result.notScored.includes(g.id)} highlighted={active === pi} onEnter={() => onActive(pi)} />
              ))}
              {locked.map((id) => (
                <LockedRow key={id} id={id} />
              ))}
            </ol>
          </section>
        );
      })}
    </div>
  );
}

function Pill({ className, children }: { className: string; children: ReactNode }) {
  return <span className={`inline-flex items-center rounded-full border px-3 py-1 text-sm font-medium ${className}`}>{children}</span>;
}

/** Overall score, archetype, origin and verdict above the report. */
function Summary({ result }: { result: ScoreResult }) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex min-w-0 flex-col gap-2">
        <a href={`https://github.com/${result.fullName}`} className="truncate text-sm text-zinc-400 hover:text-zinc-200" rel="noopener noreferrer" target="_blank">
          github.com/{result.fullName}
        </a>
        <h2 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">{result.archetype}</h2>
        <p className="text-sm text-zinc-400">{result.verdict}</p>
        <div className="flex flex-wrap items-center gap-2">
          {result.origin ? (
            <Pill className={ORIGIN_STYLE[result.origin.label]}>
              {result.origin.label}
            </Pill>
          ) : null}
          <Pill className="border-white/10 bg-white/[0.03] text-zinc-300">{result.depth === "deep" ? "Deep pass, 32 genres" : "Standard pass, 20 genres"}</Pill>
        </div>
        {result.origin ? (
          <p className="text-xs text-zinc-400">
            Origin estimate: {result.origin.reason}. Heuristic, may be wrong.
          </p>
        ) : null}
      </div>
      <div className="flex items-baseline gap-1">
        <span className="text-6xl font-semibold tabular-nums tracking-tight" style={{ color: result.unavailable ? "#a1a1aa" : scoreColor(result.overall) }}>
          <CountUp value={result.overall} />
        </span>
        <span className="text-lg text-zinc-400">/100</span>
      </div>
    </div>
  );
}

/**
 * The full report for one card: summary, rendered PNG with share actions, pillar radar,
 * every genre with evidence, the deep pass panel, tips, exports and the two notes. The
 * standard result comes from props; this component never calls /api/score. The deep pass
 * runs only when the visitor opens the panel and submits their own key.
 */
export function VibeCardPreview({ owner, repo, result, imageSrc, error = null }: VibeCardPreviewProps) {
  const [active, setActive] = useState<number | null>(null);
  const [deep, setDeep] = useState<{ result: ScoreResult; src: string } | null>(null);
  const shown = deep?.result ?? result;
  const src = deep?.src ?? imageSrc;
  const alt = shown ? cardAltText(shown) : `VibeCard for ${owner}/${repo}`;
  const pillars = shown ? pillarScores(shown.genres) : [];
  const activePillar = active === null ? null : pillars[active];

  return (
    <div className="fade-in flex w-full flex-col gap-8">
      {shown ? <Summary result={shown} /> : null}

      {deep ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-violet-400/20 bg-violet-500/[0.06] px-4 py-3 text-sm text-violet-100">
          <span>Showing the deep pass. It is not saved anywhere; the permalink and badge show the standard 20-genre pass.</span>
          <button type="button" onClick={() => setDeep(null)} className="rounded-lg border border-violet-300/30 px-3 py-1 text-xs hover:bg-violet-500/10">
            Show standard pass
          </button>
        </div>
      ) : null}

      <div className="grid w-full grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          <CardImage key={src} src={src} alt={alt} label={`${owner}/${repo}`} />
          <ShareActions owner={owner} repo={repo} imageSrc={src} deep={deep !== null} />
        </div>

        {error ? (
          <p className="text-sm text-red-400">{error}</p>
        ) : shown === null ? null : (
          <div className="flex flex-col gap-6">
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-white/5 bg-white/[0.02] p-4">
              <InteractiveRadar
                labels={pillars.map((p) => p.label)}
                series={[{ name: shown.fullName, scores: pillars.map((p) => p.score ?? 0), color: "#8b5cf6" }]}
                active={active}
                onActive={setActive}
              />
              <div className="flex min-h-[44px] w-full flex-col items-center justify-center text-center" aria-live="polite">
                {activePillar ? (
                  <>
                    <p className="text-sm text-zinc-200">
                      {activePillar.label} <span className="font-semibold tabular-nums">{activePillar.score ?? "n/a"}</span>
                    </p>
                    <p className="text-xs text-zinc-400">Mean of {activePillar.count} genres. They are highlighted below.</p>
                  </>
                ) : (
                  <p className="text-xs text-zinc-400">Six pillars, each the mean of its genres. Point at one to find its genres below.</p>
                )}
              </div>
            </div>
            {shown.notScored.length > 0 && shown.unavailable === false ? (
              <p className="rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-xs text-amber-300">
                {shown.notScored.length === 1 ? "One genre was" : `${shown.notScored.length} genres were`} not scored because a data source did not answer. They count as 50.
              </p>
            ) : null}
            <GenreBreakdown result={shown} active={active} onActive={setActive} />
          </div>
        )}
      </div>

      {shown && shown.unavailable === false ? (
        <>
          <DeepPassPanel
            repo={`${owner}/${repo}`}
            onResult={(r, png) => {
              setDeep({ result: r, src: `data:image/png;base64,${png}` });
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          />
          <AnalysisNotes depth={shown.depth} />
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <TipsPanel result={shown} />
            <ExportPanel result={shown} />
          </div>
        </>
      ) : null}
    </div>
  );
}

export default VibeCardPreview;
