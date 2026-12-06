"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { MESSAGES } from "@/lib/errors";
import { cardImagePath } from "@/lib/permalink";
import { readScoreResponse } from "@/lib/score-client";
import { SAMPLE_REPOS, permalinkPath } from "@/lib/share";
import type { ScoreResult } from "@/lib/types";
import dynamic from "next/dynamic";
import { useTurnstile } from "./useTurnstile";

// The full report is needed only after a score, so its code loads then, not on first paint.
const VibeCardPreview = dynamic(() => import("./VibeCardPreview").then((m) => m.VibeCardPreview));

type State =
  | { kind: "idle" }
  | { kind: "loading"; repo: string; startedAt: number }
  | { kind: "error"; message: string }
  | { kind: "done"; result: ScoreResult; v: string | null };

/** Seconds since startedAt, ticking once a second while mounted. */
function useElapsed(startedAt: number): number {
  const [now, setNow] = useState(startedAt);
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [startedAt]);
  return Math.max(0, Math.floor((now - startedAt) / 1000));
}

/** Shown while /api/score runs: what is happening and how long it has taken. */
function Progress({ repo, startedAt }: { repo: string; startedAt: number }) {
  const elapsed = useElapsed(startedAt);
  return (
    <div className="fade-in mx-auto flex w-full max-w-xl flex-col gap-3 rounded-2xl border border-white/10 bg-white/[0.02] p-5" role="status">
      <div className="flex items-baseline justify-between gap-4 text-sm">
        <span className="truncate text-zinc-200">Reading {repo} from GitHub</span>
        <span className="tabular-nums text-zinc-400">{elapsed}s</span>
      </div>
      <div className="relative h-1 w-full overflow-hidden rounded-full bg-white/5">
        <div className="indeterminate absolute inset-y-0 w-1/3 rounded-full bg-violet-500" />
      </div>
      <p className="text-xs text-zinc-400">
        {elapsed < 8
          ? "Fetching metadata, the file tree, the README and dependency releases, then scoring 20 genres."
          : "Large repos take longer. Most finish within 20 seconds."}
      </p>
    </div>
  );
}

/** One-click samples: each opens the sample's permalink page, scored on the server. */
export function SampleRepos() {
  return (
    <div className="flex flex-wrap items-center justify-center gap-2 text-sm">
      <span className="text-zinc-400">Try</span>
      {SAMPLE_REPOS.map((r) => {
        const [owner, repo] = r.split("/");
        return (
          <Link
            key={r}
            href={permalinkPath(owner, repo)}
            prefetch={false}
            className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 font-mono text-xs text-zinc-300 transition-colors hover:border-violet-400/60 hover:text-white"
          >
            {r}
          </Link>
        );
      })}
    </div>
  );
}

/** The repo input. Scoring runs on the server through /api/score. `idle` fills the preview area before the first score. */
export function UrlForm({ idle = null }: { idle?: ReactNode }) {
  const [value, setValue] = useState("");
  const [state, setState] = useState<State>({ kind: "idle" });
  const [token, setToken] = useState<string | null>(null);
  // Turnstile loads on the first focus or pointer on the form, so first paint carries no outside script.
  const [armed, setArmed] = useState(false);
  const arm = () => setArmed(true);
  const turnstile = useTurnstile(setToken, armed);
  const loading = state.kind === "loading";
  const waitingForCheck = turnstile.enabled && token === null;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const repo = value.trim();
    if (repo.length === 0) {
      setState({ kind: "error", message: MESSAGES.invalidInput });
      return;
    }
    setState({ kind: "loading", repo, startedAt: Date.now() });
    try {
      const headers: Record<string, string> = {};
      if (token) headers["x-turnstile-token"] = token;
      const res = await fetch(`/api/score?repo=${encodeURIComponent(repo)}`, { headers });
      const json = await readScoreResponse(res);
      setState(json.ok ? { kind: "done", result: json.result, v: json.v ?? null } : { kind: "error", message: json.error });
    } catch {
      setState({ kind: "error", message: MESSAGES.network });
    } finally {
      // Turnstile tokens are single use.
      if (turnstile.enabled) turnstile.reset();
    }
  }

  return (
    <div className="flex w-full flex-col items-center">
      <form onSubmit={onSubmit} onFocus={arm} onPointerEnter={arm} onTouchStart={arm} className="mx-auto flex w-full max-w-xl flex-col gap-3 sm:flex-row" noValidate>
        <label htmlFor="repo-url" className="sr-only">
          GitHub repo URL
        </label>
        <input
          id="repo-url"
          name="repo"
          type="text"
          inputMode="url"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          placeholder="github.com/owner/repo or owner/repo"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="h-12 w-full shrink-0 rounded-xl border border-white/10 bg-black/40 sm:w-auto sm:flex-1 px-4 font-mono text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/30 focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading || waitingForCheck}
          aria-busy={loading}
          className="h-12 rounded-xl bg-violet-600 px-6 text-sm font-medium text-white transition-colors hover:bg-violet-500 focus-visible:ring-2 focus-visible:ring-violet-300 focus-visible:outline-none disabled:cursor-wait disabled:opacity-60"
        >
          {loading ? "Scoring" : "Make card"}
        </button>
      </form>
      {turnstile.enabled ? <div ref={turnstile.ref} className="mt-4 min-h-[65px]" /> : null}
      <div className="mt-5">
        <SampleRepos />
      </div>

      <div className="mt-12 w-full" aria-live="polite">
        {state.kind === "idle" && idle}
        {state.kind === "error" && (
          <p className="mx-auto max-w-xl rounded-lg border border-red-500/20 bg-red-500/5 px-4 py-3 text-center text-sm text-red-300">{state.message}</p>
        )}
        {state.kind === "loading" && <Progress repo={state.repo} startedAt={state.startedAt} />}
        {state.kind === "done" && (
          <VibeCardPreview
            key={state.result.fullName}
            owner={state.result.owner}
            repo={state.result.repo}
            result={state.result}
            imageSrc={cardImagePath(state.result.owner, state.result.repo, state.v)}
          />
        )}
      </div>
    </div>
  );
}

export default UrlForm;
