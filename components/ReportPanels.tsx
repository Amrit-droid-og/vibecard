"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ACCURACY_NOTE, auditJson, auditMarkdown, depthNote } from "@/lib/export";
import { improvementPrompt } from "@/lib/improvement-prompt";
import { shareLinks } from "@/lib/share";
import type { ScoreResult } from "@/lib/types";

/** Copies text and reports which button did it for two seconds. */
export function useCopy(): [string | null, (key: string, text: string) => Promise<void>] {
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

export function useOrigin(): string {
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  return origin;
}

function download(name: string, type: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const smallButton =
  "inline-flex h-9 items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] px-3 text-xs font-medium text-zinc-200 transition-colors hover:border-violet-400/60 hover:bg-white/[0.06] focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:outline-none";

function Panel({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-white/5 bg-white/[0.02] p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-medium text-zinc-100">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** Full versions of the depth note and the accuracy caution. */
export function AnalysisNotes({ depth }: { depth: ScoreResult["depth"] }) {
  return (
    <div className="grid grid-cols-1 gap-3 text-xs leading-relaxed sm:grid-cols-2">
      <p className="rounded-xl border border-sky-500/15 bg-sky-500/[0.04] px-4 py-3 text-sky-100/80">
        <span className="font-medium text-sky-200">Analysis depth. </span>
        {depthNote(depth)}
      </p>
      <p className="rounded-xl border border-amber-500/15 bg-amber-500/[0.04] px-4 py-3 text-amber-100/80">
        <span className="font-medium text-amber-200">Accuracy. </span>
        {ACCURACY_NOTE}
      </p>
    </div>
  );
}

/** Ranked improvements and the copy-ready improvement prompt. */
export function TipsPanel({ result }: { result: ScoreResult }) {
  const [copied, copy] = useCopy();
  const prompt = improvementPrompt(result);
  return (
    <Panel
      title="How to raise this score"
      aside={
        <button type="button" className={smallButton} onClick={() => copy("prompt", prompt)}>
          {copied === "prompt" ? "Prompt copied" : "Copy improvement prompt"}
        </button>
      }
    >
      {result.tips.length === 0 ? (
        <p className="text-sm text-zinc-400">Every genre scores 80 or more. The prompt lists the weakest genres if you want to go further.</p>
      ) : (
        <ol className="flex flex-col gap-2">
          {result.tips.map((t, i) => (
            <li key={t.genre} className="flex gap-3 rounded-lg bg-black/20 px-3 py-2.5">
              <span className="mt-0.5 text-xs tabular-nums text-zinc-500">{i + 1}</span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                  <span className="text-zinc-200">
                    {t.label} <span className="text-zinc-500">at {t.score}</span>
                  </span>
                  <span className="text-xs tabular-nums text-emerald-300">
                    about +{t.gain} genre, +{t.overallGain} overall
                  </span>
                </span>
                <span className="text-xs leading-relaxed text-zinc-400">{t.action}</span>
              </span>
            </li>
          ))}
        </ol>
      )}
      <details className="group rounded-lg border border-white/5 bg-black/30">
        <summary className="cursor-pointer px-3 py-2 text-xs text-zinc-400 hover:text-zinc-200">Show the improvement prompt</summary>
        <pre className="max-h-80 overflow-auto px-3 pb-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-zinc-400">{prompt}</pre>
      </details>
      <p className="text-xs text-zinc-500">Paste the prompt into your coding assistant. Gains are estimates from the scoring weights.</p>
    </Panel>
  );
}

/** Audit downloads, the Markdown summary and social share links. */
export function ExportPanel({ result }: { result: ScoreResult }) {
  const origin = useOrigin();
  const [copied, copy] = useCopy();
  const base = `${result.owner}-${result.repo}-vibecard-${result.depth}`;
  const permalink = `${origin}/card/${result.owner}/${result.repo}`;
  return (
    <Panel title="Export and share">
      <div className="flex flex-wrap gap-2">
        <button type="button" className={smallButton} onClick={() => download(`${base}.json`, "application/json", JSON.stringify(auditJson(result, origin), null, 2))}>
          Download JSON
        </button>
        <button type="button" className={smallButton} onClick={() => download(`${base}.md`, "text/markdown", auditMarkdown(result, origin))}>
          Download Markdown
        </button>
        <button type="button" className={smallButton} onClick={() => copy("md", auditMarkdown(result, origin))}>
          {copied === "md" ? "Summary copied" : "Copy Markdown summary"}
        </button>
        <button type="button" className={smallButton} onClick={() => copy("json", JSON.stringify(auditJson(result, origin), null, 2))}>
          {copied === "json" ? "JSON copied" : "Copy JSON"}
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="text-zinc-500">Share the permalink on</span>
        {shareLinks(permalink, result.fullName, result.overall).map((l) => (
          <a key={l.id} href={l.href} target="_blank" rel="noopener noreferrer" className="rounded-full border border-white/10 px-2.5 py-1 text-zinc-300 hover:border-violet-400/60 hover:text-white">
            {l.label}
          </a>
        ))}
      </div>
      {result.depth === "deep" ? <p className="text-xs text-zinc-500">Share links point to the permalink, which always shows the standard 20-genre pass.</p> : null}
    </Panel>
  );
}
