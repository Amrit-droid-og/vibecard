"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { MESSAGES } from "@/lib/errors";
import { scoreColor } from "@/lib/score-color";
import { badgeMarkdown, badgePath, comparePath, permalinkPath } from "@/lib/share";
import type { ScoreResult } from "@/lib/types";
import { InteractiveRadar } from "./InteractiveRadar";

export interface VibeCardPreviewProps {
  owner: string;
  repo: string;
  /** Scores computed on the server (permalink page) or returned to the form; null on error. */
  result: ScoreResult | null;
  /** Image path built on the server: /api/card?repo=owner/name&v=<hash>. */
  imageSrc: string;
  /** Plain error to show in place of the report. */
  error?: string | null;
}

/** Short notes for genres whose scale needs one. */
export const GENRE_NOTES: Record<string, string> = {
  "abandonment-risk": "100 means no risk",
  "chaos-factor": "not part of overall",
};

/** Plain-language description of the card for alt text. */
export function cardAltText(r: ScoreResult): string {
  return `VibeCard for ${r.fullName}: overall score ${r.overall} of 100, archetype ${r.archetype}. ${r.verdict}`;
}

/** Copies text and reports "Copied" for two seconds. */
function useCopy(): [string | null, (key: string, text: string) => Promise<void>] {
  const [copied, setCopied] = useState<string | null>(null);
  const timer = useRef<number | null>(null);
  async function copy(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(null), 2000);
    } catch {
      setCopied(null);
    }
  }
  return [copied, copy];
}

function CardImage({ src, alt, result }: { src: string; alt: string; result: ScoreResult | null }) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);
  useEffect(() => {
    // The image may finish loading before hydration attaches onLoad.
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) setLoaded(true);
  }, []);
  return (
    <div className="relative aspect-square w-full overflow-hidden rounded-2xl border border-white/10 bg-zinc-950/60 shadow-2xl shadow-violet-950/40">
      {loaded === false && failed === false && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
          <div className="shimmer absolute inset-0" />
          <p className="relative text-sm text-zinc-400">
            Rendering the 1200x1200 card{result ? ` for ${result.fullName}` : ""}.
          </p>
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
        className={`h-full w-full transition-opacity duration-500 ${loaded ? "opacity-100" : "opacity-0"}`}
      />
    </div>
  );
}

function ActionButton({ onClick, children, primary = false }: { onClick: () => void; children: React.ReactNode; primary?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex h-10 items-center justify-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:outline-none ${
        primary ? "bg-violet-600 text-white hover:bg-violet-500" : "border border-white/10 bg-white/[0.03] text-zinc-200 hover:border-violet-400/60 hover:bg-white/[0.06]"
      }`}
    >
      {children}
    </button>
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
};

/** Download, permalink, badge and compare actions. */
function ShareActions({ owner, repo, imageSrc }: { owner: string; repo: string; imageSrc: string }) {
  const [origin, setOrigin] = useState("");
  const [copied, copy] = useCopy();
  useEffect(() => setOrigin(window.location.origin), []);
  const permalink = `${origin}${permalinkPath(owner, repo)}`;
  const snippet = badgeMarkdown(origin, owner, repo);
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2">
        <a
          href={imageSrc}
          download={`${owner}-${repo}-vibecard.png`}
          className="col-span-2 flex h-11 items-center justify-center gap-2 rounded-lg bg-violet-600 text-sm font-medium text-white transition-colors hover:bg-violet-500 focus-visible:ring-2 focus-visible:ring-violet-300 focus-visible:outline-none"
        >
          <Icon d={ICONS.download} />
          Download PNG
        </a>
        <ActionButton onClick={() => copy("link", permalink)}>
          <Icon d={copied === "link" ? ICONS.check : ICONS.link} />
          {copied === "link" ? "Link copied" : "Copy link"}
        </ActionButton>
        <ActionButton onClick={() => copy("badge", snippet)}>
          <Icon d={copied === "badge" ? ICONS.check : ICONS.badge} />
          {copied === "badge" ? "Badge copied" : "Copy badge"}
        </ActionButton>
        <Link
          href={comparePath(`${owner}/${repo}`)}
          prefetch={false}
          className="col-span-2 flex h-10 items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] text-sm font-medium text-zinc-200 transition-colors hover:border-violet-400/60 hover:bg-white/[0.06]"
        >
          <Icon d={ICONS.compare} />
          Compare with another repo
        </Link>
      </div>
      <div className="flex flex-col gap-2 rounded-lg border border-white/5 bg-black/20 p-3">
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-zinc-500">README badge</span>
          <img src={badgePath(owner, repo)} alt={`VibeCard badge for ${owner}/${repo}`} height={20} className="h-5 w-auto" />
        </div>
        <code className="block truncate font-mono text-[11px] text-zinc-500" title={snippet}>
          {snippet}
        </code>
      </div>
    </div>
  );
}

/** Per-genre rows with score bars and evidence; hovering or focusing a row highlights its radar axis. */
function GenreList({ result, active, onActive }: { result: ScoreResult; active: number | null; onActive: (i: number | null) => void }) {
  return (
    <ol className="flex flex-col divide-y divide-white/5" onMouseLeave={() => onActive(null)}>
      {result.genres.map((g, i) => {
        const notScored = result.notScored.includes(g.id);
        const color = notScored ? "#71717a" : g.id === "chaos-factor" ? "#fbbf24" : scoreColor(g.score);
        return (
          <li key={g.id}>
            <button
              type="button"
              onMouseEnter={() => onActive(i)}
              onFocus={() => onActive(i)}
              onBlur={() => onActive(null)}
              aria-describedby={`ev-${g.id}`}
              className={`flex w-full flex-col gap-1.5 rounded-md px-2 py-2.5 text-left transition-colors focus-visible:outline-none ${active === i ? "bg-white/[0.06]" : "hover:bg-white/[0.03]"}`}
            >
              <span className="flex items-baseline justify-between gap-3 text-sm">
                <span className="text-zinc-200">
                  {g.label}
                  {notScored ? (
                    <span className="ml-2 text-xs text-amber-400">not scored</span>
                  ) : GENRE_NOTES[g.id] ? (
                    <span className="ml-2 text-xs text-zinc-500">{GENRE_NOTES[g.id]}</span>
                  ) : null}
                </span>
                <span className="font-semibold tabular-nums" style={{ color }}>
                  {g.score}
                </span>
              </span>
              <span className="block h-1 w-full overflow-hidden rounded-full bg-white/5">
                <span className="bar block h-1 rounded-full" style={{ width: `${g.score}%`, backgroundColor: color, animationDelay: `${i * 40}ms` }} />
              </span>
              <span id={`ev-${g.id}`} className="text-xs leading-snug text-zinc-500">
                {g.evidence}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/** Overall score, archetype and verdict above the report. */
function Summary({ result }: { result: ScoreResult }) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex min-w-0 flex-col gap-1">
        <a
          href={`https://github.com/${result.fullName}`}
          className="truncate text-sm text-zinc-400 hover:text-zinc-200"
          rel="noopener noreferrer"
          target="_blank"
        >
          github.com/{result.fullName}
        </a>
        <h2 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">{result.archetype}</h2>
        <p className="text-sm text-zinc-400">{result.verdict}</p>
      </div>
      <div className="flex items-baseline gap-1">
        <span className="text-6xl font-semibold tabular-nums tracking-tight" style={{ color: result.unavailable ? "#a1a1aa" : scoreColor(result.overall) }}>
          {result.overall}
        </span>
        <span className="text-lg text-zinc-500">/100</span>
      </div>
    </div>
  );
}

/**
 * The full report for one card: summary, rendered PNG with share actions, interactive radar
 * and per-genre evidence. Everything comes from props; this component never calls the API.
 */
export function VibeCardPreview({ owner, repo, result, imageSrc, error = null }: VibeCardPreviewProps) {
  const [active, setActive] = useState<number | null>(null);
  const alt = result ? cardAltText(result) : `VibeCard for ${owner}/${repo}`;
  const activeGenre = result && active !== null ? result.genres[active] : null;
  const muted = result ? result.genres.map((g, i) => (result.notScored.includes(g.id) ? i : -1)).filter((i) => i >= 0) : [];

  return (
    <div className="fade-in flex w-full flex-col gap-8">
      {result ? <Summary result={result} /> : null}

      <div className="grid w-full grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          <CardImage src={imageSrc} alt={alt} result={result} />
          <ShareActions owner={owner} repo={repo} imageSrc={imageSrc} />
        </div>

        {error ? (
          <p className="text-sm text-red-400">{error}</p>
        ) : result === null ? null : (
          <div className="flex flex-col gap-6">
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-white/5 bg-white/[0.02] p-4">
              <InteractiveRadar
                labels={result.genres.map((g) => g.short)}
                series={[{ name: result.fullName, scores: result.genres.map((g) => g.score), color: "#8b5cf6" }]}
                active={active}
                onActive={setActive}
                muted={muted}
              />
              <div className="flex min-h-[44px] w-full flex-col items-center justify-center text-center" aria-live="polite">
                {activeGenre ? (
                  <>
                    <p className="text-sm text-zinc-200">
                      {activeGenre.label} <span className="font-semibold tabular-nums">{activeGenre.score}</span>
                    </p>
                    <p className="text-xs text-zinc-500">{activeGenre.evidence}</p>
                  </>
                ) : (
                  <p className="text-xs text-zinc-500">Point at an axis or a genre to see what drove its score.</p>
                )}
              </div>
            </div>
            {result.notScored.length > 0 && result.unavailable === false ? (
              <p className="rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-xs text-amber-300">
                {result.notScored.length === 1 ? "One genre was" : `${result.notScored.length} genres were`} not scored because a data source did not answer. They count as 50.
              </p>
            ) : null}
            <GenreList result={result} active={active} onActive={setActive} />
          </div>
        )}
      </div>
    </div>
  );
}

export default VibeCardPreview;
