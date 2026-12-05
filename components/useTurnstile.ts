"use client";

import { useEffect, useRef } from "react";
import { TURNSTILE_SITE_KEY } from "@/lib/score-client";

const TURNSTILE_SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

interface TurnstileApi {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  reset: (id: string) => void;
}


/**
 * Turnstile widget, rendered only when NEXT_PUBLIC_TURNSTILE_SITE_KEY is set at build time.
 * The script loads only in that case, so a default build has no outside scripts.
 */
export function useTurnstile(onToken: (token: string | null) => void, active = true) {
  const ref = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const enabled = TURNSTILE_SITE_KEY.length > 0;

  useEffect(() => {
    if (enabled === false || active === false) return;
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
  }, [enabled, active, onToken]);

  const reset = () => {
    const api = (window as unknown as { turnstile?: TurnstileApi }).turnstile;
    if (api && widgetId.current !== null) api.reset(widgetId.current);
    onToken(null);
  };

  return { enabled, ref, reset };
}

