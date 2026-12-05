"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { MESSAGES } from "@/lib/errors";
import { cardImagePath } from "@/lib/permalink";
import { TURNSTILE_SITE_KEY, readScoreResponse } from "@/lib/score-client";
import type { ScoreResult } from "@/lib/types";
import { VibeCardPreview } from "./VibeCardPreview";

type State =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "done"; result: ScoreResult; v: string | null };

interface TurnstileApi {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  reset: (id: string) => void;
}

const TURNSTILE_SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

/**
 * Turnstile widget, rendered only when NEXT_PUBLIC_TURNSTILE_SITE_KEY is set at build time.
 * The script loads only in that case, so a default build has no outside scripts.
 */
function useTurnstile(onToken: (token: string | null) => void) {
  const ref = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const enabled = TURNSTILE_SITE_KEY.length > 0;

  useEffect(() => {
    if (enabled === false) return;
    const mount = () => {
      const api = (window as unknown as { turnstile?: TurnstileApi }).turnstile;
      if (api === undefined || ref.current === null || widgetId.current !== null) return;
      widgetId.current = api.render(ref.current, {
        sitekey: TURNSTILE_SITE_KEY,
        theme: "dark",
        callback: (token: string) => onToken(token),
        "expired-callback": () => onToken(null),
        "error-callback": () => onToken(null),
      });
    };
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${TURNSTILE_SCRIPT}"]`);
    if (existing) {
      mount();
      existing.addEventListener("load", mount);
      return () => existing.removeEventListener("load", mount);
    }
    const script = document.createElement("script");
    script.src = TURNSTILE_SCRIPT;
    script.async = true;
    script.addEventListener("load", mount);
    document.head.appendChild(script);
    return () => script.removeEventListener("load", mount);
  }, [enabled, onToken]);

  const reset = () => {
    const api = (window as unknown as { turnstile?: TurnstileApi }).turnstile;
    if (api && widgetId.current !== null) api.reset(widgetId.current);
    onToken(null);
  };

  return { enabled, ref, reset };
}

/** The only input on the site: a repo URL. Scoring runs on the server through /api/score. */
export function UrlForm() {
  const [value, setValue] = useState("");
  const [state, setState] = useState<State>({ kind: "idle" });
  const [token, setToken] = useState<string | null>(null);
  const turnstile = useTurnstile(setToken);
  const loading = state.kind === "loading";
  const waitingForCheck = turnstile.enabled && token === null;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const repo = value.trim();
    if (repo.length === 0) {
      setState({ kind: "error", message: MESSAGES.invalidInput });
      return;
    }
    setState({ kind: "loading" });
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
      <form onSubmit={onSubmit} className="flex w-full flex-col gap-3 sm:flex-row" noValidate>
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
          placeholder="github.com/owner/repo"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="h-12 flex-1 rounded-lg border border-zinc-700 bg-zinc-950/60 px-4 text-base text-zinc-100 placeholder:text-zinc-500 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/40 focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading || waitingForCheck}
          aria-busy={loading}
          className="h-12 rounded-lg bg-violet-600 px-6 font-medium text-white transition-colors hover:bg-violet-500 disabled:cursor-wait disabled:opacity-60"
        >
          {loading ? "Scoring" : "Make card"}
        </button>
      </form>
      {turnstile.enabled ? <div ref={turnstile.ref} className="mt-4 min-h-[65px]" /> : null}

      <div className="mt-10 w-full" aria-live="polite">
        {state.kind === "error" && <p className="text-center text-sm text-red-400">{state.message}</p>}
        {state.kind === "loading" && <p className="text-center text-sm text-zinc-400">Reading the repo from GitHub.</p>}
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
