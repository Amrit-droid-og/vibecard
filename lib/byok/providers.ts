/**
 * Provider adapters for the deep pass. One HTTPS request per pass, with the visitor's key in
 * a header, a timeout, no redirects and a cap on the reply size. The key is used for that
 * request only: it is never stored, cached, logged or put into an error message.
 */

import { resolveEndpoint } from "./endpoint";
import { type PinnedTarget, pinnedPost } from "./pinned";
import { ByokError } from "./errors";
import { PROVIDER_IDS, type ProviderId } from "./messages";

export interface ByokConfig {
  provider: ProviderId;
  /** Model ID exactly as the provider names it. */
  model: string;
  key: string;
  /** Base URL for an OpenAI-compatible endpoint, for example https://host/v1. */
  baseUrl?: string;
}

export const PROVIDER_TIMEOUT_MS = 60_000;
const MAX_REPLY_BYTES = 2_000_000;
const MODEL_RE = /^[A-Za-z0-9][A-Za-z0-9._:/@+-]{0,119}$/;
const KEY_RE = /^[\x21-\x7e]{8,512}$/;

/** Validates the settings from a request body. Throws ByokError("badConfig") on anything malformed. */
export function parseByokConfig(body: unknown): ByokConfig {
  const b = (body ?? {}) as Record<string, unknown>;
  const provider = b.provider;
  const model = typeof b.model === "string" ? b.model.trim() : "";
  const key = typeof b.key === "string" ? b.key.trim() : "";
  if (typeof provider !== "string" || (PROVIDER_IDS as string[]).includes(provider) === false) throw new ByokError("badConfig", 400);
  if (MODEL_RE.test(model) === false || KEY_RE.test(key) === false) throw new ByokError("badConfig", 400);
  const cfg: ByokConfig = { provider: provider as ProviderId, model, key };
  if (provider === "compatible") {
    if (typeof b.baseUrl !== "string" || b.baseUrl.trim() === "") throw new ByokError("badEndpoint", 400);
    cfg.baseUrl = b.baseUrl.trim();
  }
  return cfg;
}

interface Request {
  url: string;
  /** Set for custom endpoints: connect to this checked address only. */
  pinned?: PinnedTarget;
  headers: Record<string, string>;
  body: unknown;
  read: (json: unknown) => string | null;
}

function openAiShape(url: string, cfg: ByokConfig, system: string, user: string, jsonMode: boolean): Request {
  return {
    url,
    headers: { Authorization: `Bearer ${cfg.key}` },
    body: {
      model: cfg.model,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      ...(jsonMode ? { response_format: { type: "json_object" } } : {}),
    },
    read: (j) => {
      const content = (j as { choices?: { message?: { content?: unknown } }[] }).choices?.[0]?.message?.content;
      return typeof content === "string" ? content : null;
    },
  };
}

async function buildRequest(cfg: ByokConfig, system: string, user: string): Promise<Request> {
  switch (cfg.provider) {
    case "openai":
      return openAiShape("https://api.openai.com/v1/chat/completions", cfg, system, user, true);
    case "compatible": {
      const target = await resolveEndpoint(cfg.baseUrl ?? "");
      const url = `${target.url.toString().replace(/\/+$/, "")}/chat/completions`;
      return { ...openAiShape(url, cfg, system, user, false), pinned: { ...target, url: new URL(url) } };
    }
    case "anthropic":
      return {
        url: "https://api.anthropic.com/v1/messages",
        headers: { "x-api-key": cfg.key, "anthropic-version": "2023-06-01" },
        body: { model: cfg.model, max_tokens: 4096, system, messages: [{ role: "user", content: user }] },
        read: (j) => {
          const parts = (j as { content?: { type?: string; text?: unknown }[] }).content ?? [];
          const text = parts.filter((p) => p.type === "text" && typeof p.text === "string").map((p) => p.text as string).join("");
          return text.length > 0 ? text : null;
        },
      };
    case "gemini":
      return {
        url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent`,
        headers: { "x-goog-api-key": cfg.key },
        body: {
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: [{ text: user }] }],
          generationConfig: { responseMimeType: "application/json", temperature: 0 },
        },
        read: (j) => {
          const parts = (j as { candidates?: { content?: { parts?: { text?: unknown }[] } }[] }).candidates?.[0]?.content?.parts ?? [];
          const text = parts.map((p) => (typeof p.text === "string" ? p.text : "")).join("");
          return text.length > 0 ? text : null;
        },
      };
  }
}

/** Maps a provider HTTP status to a plain error. */
export function providerError(status: number): ByokError {
  if (status === 401 || status === 403) return new ByokError("invalidKey", 400);
  if (status === 404) return new ByokError("modelNotFound", 400);
  if (status === 429) return new ByokError("rateLimited", 429);
  if (status === 408 || status === 504) return new ByokError("timeout", 504);
  // Some providers answer 400 for a malformed or revoked key.
  return new ByokError("failed", 502);
}

/** Sends one request to the chosen provider and returns the model's text reply. */
export async function callProvider(cfg: ByokConfig, system: string, user: string, timeoutMs: number = PROVIDER_TIMEOUT_MS): Promise<string> {
  const req = await buildRequest(cfg, system, user);
  const headers = { "Content-Type": "application/json", ...req.headers };
  const payload = JSON.stringify(req.body);
  let status: number;
  let text: string;
  if (req.pinned) {
    const reply = await pinnedPost(req.pinned, headers, payload, timeoutMs, MAX_REPLY_BYTES);
    status = reply.status;
    text = reply.text;
  } else {
    let res: Response;
    try {
      res = await fetch(req.url, { method: "POST", headers, body: payload, redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(timeoutMs) });
    } catch (err) {
      const name = (err as { name?: string } | null)?.name;
      throw name === "TimeoutError" || name === "AbortError" ? new ByokError("timeout", 504) : new ByokError("failed", 502);
    }
    status = res.status;
    if (res.ok === false) {
      await res.body?.cancel().catch(() => undefined);
      throw providerError(status);
    }
    text = await res.text().catch(() => "");
  }
  if (status < 200 || status >= 300) throw providerError(status);
  if (text.length === 0 || text.length > MAX_REPLY_BYTES) throw new ByokError("badReply", 502);
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new ByokError("badReply", 502);
  }
  const out = req.read(json);
  if (out === null) throw new ByokError("badReply", 502);
  return out;
}
