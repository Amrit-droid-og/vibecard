"use client";

import { useEffect, useRef, useState } from "react";
import { MESSAGES } from "@/lib/errors";
import type { ScoreResult } from "@/lib/types";
import { RadarChart } from "./RadarChart";

export interface VibeCardPreviewProps {
  owner: string;
  repo: string;
  /** Scores computed on the server (permalink page) or returned to the form; null on error. */
  result: ScoreResult | null;
  /** Image path built on the server: /api/card?repo=owner/name&v=<hash>. */
  imageSrc: string;
  /** Plain error to show in place of the per-genre list. */
  error?: string | null;
}

const NOTES: Record<string, string> = {
  "abandonment-risk": "100 means no risk",
  "chaos-factor": "not part of overall",
};

function barColor(score: number): string {
  if (score < 40) return "bg-red-500";
  if (score <= 70) return "bg-amber-500";
  return "bg-green-500";
}

/** Plain-language description of the card for alt text. */
export function cardAltText(r: ScoreResult): string {
  return `VibeCard for ${r.fullName}: overall score ${r.overall} of 100, archetype ${r.archetype}. ${r.verdict}`;
}

/** Shows the rendered PNG, download and permalink actions, and the per-genre scores. */
export function VibeCardPreview({ owner, repo, result, imageSrc, error = null }: VibeCardPreviewProps) {
  const [loaded, setLoaded] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const [permalink, setPermalink] = useState(`/card/${owner}/${repo}`);
  const [copied, setCopied] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);

  const cardUrl = imageSrc;

  useEffect(() => {
    setPermalink(`${window.location.origin}/card/${owner}/${repo}`);
  }, [owner, repo]);

  useEffect(() => {
    // The image may finish loading before hydration attaches onLoad.
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) setLoaded(true);
  }, []);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(permalink);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="flex w-full flex-col items-center gap-8">
      <div className="relative aspect-square w-full max-w-[600px] overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950/40">
        {loaded === false && imageFailed === false && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4">
            {result ? <RadarChart scores={result.genres.map((g) => g.score)} size={300} /> : null}
            <p className="text-sm text-zinc-400">Rendering the card.</p>
          </div>
        )}
        {imageFailed && (
          <div className="absolute inset-0 flex items-center justify-center">
            <p className="text-sm text-red-400">{MESSAGES.render}</p>
          </div>
        )}
        <img
          ref={imgRef}
          src={cardUrl}
          width={1200}
          height={1200}
          alt={result ? cardAltText(result) : `VibeCard for ${owner}/${repo}`}
          onLoad={() => setLoaded(true)}
          onError={() => setImageFailed(true)}
          className={`h-full w-full ${loaded ? "opacity-100" : "opacity-0"}`}
        />
      </div>

      <div className="flex w-full max-w-[600px] flex-col gap-3">
        <a
          href={cardUrl}
          download={`${owner}-${repo}-vibecard.png`}
          className="flex h-11 items-center justify-center rounded-lg bg-violet-600 font-medium text-white transition-colors hover:bg-violet-500"
        >
          Download PNG
        </a>
        <div className="flex gap-2">
          <label htmlFor="permalink" className="sr-only">
            Permalink
          </label>
          <input
            id="permalink"
            readOnly
            value={permalink}
            onFocus={(e) => e.currentTarget.select()}
            className="h-11 min-w-0 flex-1 rounded-lg border border-zinc-700 bg-zinc-950/60 px-3 text-sm text-zinc-300"
          />
          <button
            type="button"
            onClick={copyLink}
            className="h-11 rounded-lg border border-zinc-700 px-4 text-sm text-zinc-200 transition-colors hover:border-violet-500"
          >
            {copied ? "Copied" : "Copy link"}
          </button>
        </div>
      </div>

      {error ? (
        <p className="text-center text-sm text-red-400">{error}</p>
      ) : result === null ? null : (
      <dl className="grid w-full max-w-[600px] grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2">
        {result.genres.map((g) => (
          <div key={g.id} className="flex flex-col gap-1">
            <div className="flex items-baseline justify-between text-sm">
              <dt className="text-zinc-300">
                {g.label}
                {result.notScored.includes(g.id) ? (
                  <span className="ml-2 text-xs text-amber-400">not scored</span>
                ) : NOTES[g.id] ? (
                  <span className="ml-2 text-xs text-zinc-500">{NOTES[g.id]}</span>
                ) : null}
              </dt>
              <dd className="font-medium text-zinc-100 tabular-nums">{g.score}</dd>
            </div>
            <div className="h-1.5 w-full rounded-full bg-zinc-800">
              <div className={`h-1.5 rounded-full ${g.id === "chaos-factor" ? "bg-amber-400" : barColor(g.score)}`} style={{ width: `${g.score}%` }} />
            </div>
          </div>
        ))}
      </dl>
      )}
    </div>
  );
}

export default VibeCardPreview;
