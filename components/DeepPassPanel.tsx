"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { PROVIDER_IDS, PROVIDER_LABELS, type ProviderId } from "@/lib/byok/messages";
import { MESSAGES } from "@/lib/errors";
import type { ApiDeepResponse, ScoreResult } from "@/lib/types";
import { useTurnstile } from "./useTurnstile";

/** localStorage entry, written only when the visitor ticks "Remember on this device". */
export const BYOK_STORAGE_KEY = "vibecard.byok.v1";

interface Saved {
  provider: ProviderId;
  model: string;
  key: string;
  baseUrl: string;
}

function readSaved(): Saved | null {
  try {
    const raw = window.localStorage.getItem(BYOK_STORAGE_KEY);
    if (raw === null) return null;
    const v = JSON.parse(raw) as Partial<Saved>;
    if (typeof v.provider !== "string" || (PROVIDER_IDS as string[]).includes(v.provider) === false) return null;
    return { provider: v.provider as ProviderId, model: String(v.model ?? ""), key: String(v.key ?? ""), baseUrl: String(v.baseUrl ?? "") };
  } catch {
    return null;
  }
}

export interface DeepPassPanelProps {
  /** owner/repo of the card on screen. */
  repo: string;
  onResult: (result: ScoreResult, png: string) => void;
}

/**
 * Settings and trigger for the 32-genre deep pass. The key goes to POST /api/deep over
 * HTTPS for one request and is kept in this browser only when the visitor opts in.
 * Turnstile loads only once the panel is opened, so a permalink stays script-free.
 */
export function DeepPassPanel({ repo, onResult }: DeepPassPanelProps) {
  const [open, setOpen] = useState(false);
  const [provider, setProvider] = useState<ProviderId>("openai");
  const [model, setModel] = useState("");
  const [key, setKey] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [remember, setRemember] = useState(false);
  const [state, setState] = useState<{ kind: "idle" } | { kind: "loading"; startedAt: number } | { kind: "error"; message: string }>({ kind: "idle" });
  const [elapsed, setElapsed] = useState(0);
  const [token, setToken] = useState<string | null>(null);
  const onToken = useCallback((t: string | null) => setToken(t), []);
  const turnstile = useTurnstile(onToken, open);

  useEffect(() => {
    const saved = readSaved();
    if (saved) {
      setProvider(saved.provider);
      setModel(saved.model);
      setKey(saved.key);
      setBaseUrl(saved.baseUrl);
      setRemember(true);
    }
  }, []);

  useEffect(() => {
    if (state.kind !== "loading") return;
    const id = window.setInterval(() => setElapsed(Math.floor((Date.now() - state.startedAt) / 1000)), 500);
    return () => window.clearInterval(id);
  }, [state]);

  function forget() {
    try {
      window.localStorage.removeItem(BYOK_STORAGE_KEY);
    } catch {
      // Storage unavailable: nothing was saved.
    }
  }

  async function run(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (remember) {
      try {
        window.localStorage.setItem(BYOK_STORAGE_KEY, JSON.stringify({ provider, model, key, baseUrl } satisfies Saved));
      } catch {
        // Storage unavailable: run without saving.
      }
    } else {
      forget();
    }
    setElapsed(0);
    setState({ kind: "loading", startedAt: Date.now() });
    try {
      const res = await fetch("/api/deep", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repo, provider, model, key, baseUrl: provider === "compatible" ? baseUrl : undefined, turnstileToken: token }),
        cache: "no-store",
      });
      const json = (await res.json().catch(() => ({ ok: false, error: MESSAGES.network }))) as ApiDeepResponse;
      if (json.ok) {
        setState({ kind: "idle" });
        onResult(json.result, json.png);
      } else {
        setState({ kind: "error", message: json.error });
      }
    } catch {
      setState({ kind: "error", message: MESSAGES.network });
    } finally {
      if (turnstile.enabled) turnstile.reset();
    }
  }

  const loading = state.kind === "loading";
  const field = "h-10 rounded-lg border border-white/10 bg-black/40 px-3 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/30 focus:outline-none";

  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.02]" aria-labelledby="deep-pass-heading">
      <button
        type="button"
        onClick={() => setOpen((o) => o === false)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
      >
        <span className="flex flex-col gap-0.5">
          <span id="deep-pass-heading" className="text-sm font-medium text-zinc-100">
            Deep pass with your own AI key
          </span>
          <span className="text-xs text-zinc-500">Adds 12 code-level genres for 32 in all. Your key is sent for this one request and not stored on the server.</span>
        </span>
        <span className="rounded-full border border-violet-400/40 px-2.5 py-0.5 text-xs text-violet-200">BYOK</span>
      </button>
      {open ? (
        <form onSubmit={run} className="flex flex-col gap-3 border-t border-white/5 px-5 py-4" autoComplete="off">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-xs text-zinc-500">
              Provider
              <select value={provider} onChange={(e) => setProvider(e.target.value as ProviderId)} className={field}>
                {PROVIDER_IDS.map((p) => (
                  <option key={p} value={p}>
                    {PROVIDER_LABELS[p]}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-zinc-500">
              Model ID
              <input value={model} onChange={(e) => setModel(e.target.value)} placeholder="As your provider names it" required spellCheck={false} className={`${field} font-mono`} />
            </label>
            {provider === "compatible" ? (
              <label className="flex flex-col gap-1 text-xs text-zinc-500 sm:col-span-2">
                Endpoint base URL
                <input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="https://host/v1" inputMode="url" required spellCheck={false} className={`${field} font-mono`} />
              </label>
            ) : null}
            <label className="flex flex-col gap-1 text-xs text-zinc-500 sm:col-span-2">
              API key
              <input type="password" value={key} onChange={(e) => setKey(e.target.value)} required autoComplete="off" spellCheck={false} className={`${field} font-mono`} />
            </label>
          </div>
          <label className="flex items-start gap-2 text-xs text-zinc-400">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => {
                setRemember(e.target.checked);
                if (e.target.checked === false) forget();
              }}
              className="mt-0.5 accent-violet-500"
            />
            Remember these settings in this browser (localStorage). Unticking removes them.
          </label>
          {turnstile.enabled ? <div ref={turnstile.ref} className="min-h-[65px]" /> : null}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={loading || (turnstile.enabled && token === null)}
              className="h-10 rounded-lg bg-violet-600 px-5 text-sm font-medium text-white transition-colors hover:bg-violet-500 disabled:cursor-wait disabled:opacity-60"
            >
              {loading ? `Running deep pass, ${elapsed}s` : "Run deep pass"}
            </button>
            <span className="text-xs text-zinc-500">Reads up to 24 source files (160 KB). Usually 20 to 60 seconds, billed to your provider account.</span>
          </div>
          {state.kind === "error" ? (
            <p role="alert" className="rounded-lg border border-red-500/20 bg-red-500/5 px-3 py-2 text-sm text-red-300">
              {state.message} The standard 20-genre result below is unchanged.
            </p>
          ) : null}
        </form>
      ) : null}
    </section>
  );
}

export default DeepPassPanel;
