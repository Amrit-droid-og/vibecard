/**
 * Guard for custom OpenAI-compatible endpoints. The server makes the call, so a visitor
 * could otherwise point it at internal addresses. Only public HTTPS hosts pass: no
 * credentials in the URL, no IP literals for private ranges, and every address the name
 * resolves to must be public. Redirects are refused by the caller.
 */

import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { ByokError } from "./errors";
import type { PinnedTarget } from "./pinned";

/** True for loopback, private, link-local, carrier-grade NAT, multicast and other non-public addresses. */
export function isPrivateAddress(ip: string): boolean {
  const v = isIP(ip);
  if (v === 4) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19)) || a >= 224
    );
  }
  if (v === 6) {
    const s = ip.toLowerCase();
    if (s === "::" || s === "::1") return true;
    if (s.startsWith("::ffff:")) return isPrivateAddress(s.slice(7));
    return /^(fc|fd|fe8|fe9|fea|feb|ff)/.test(s);
  }
  return true;
}

type Resolver = (host: string) => Promise<{ address: string }[]>;
const defaultResolver: Resolver = (host) => lookup(host, { all: true, verbatim: true });

/**
 * Parses and checks a custom base URL, and returns the public address it resolved to so the
 * request can connect to exactly that address (lib/byok/pinned.ts). Throws
 * ByokError("badEndpoint") when it is not public HTTPS.
 */
export async function resolveEndpoint(raw: string, resolve: Resolver = defaultResolver): Promise<PinnedTarget> {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new ByokError("badEndpoint", 400);
  }
  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (url.protocol !== "https:" || url.username || url.password || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".internal") || host.endsWith(".local")) {
    throw new ByokError("badEndpoint", 400);
  }
  const literal = isIP(host);
  if (literal) {
    if (isPrivateAddress(host)) throw new ByokError("badEndpoint", 400);
    return { url, address: host, family: literal === 6 ? 6 : 4 };
  }
  let addrs: { address: string }[];
  try {
    addrs = await resolve(host);
  } catch {
    throw new ByokError("badEndpoint", 400);
  }
  if (addrs.length === 0 || addrs.some((a) => isPrivateAddress(a.address))) throw new ByokError("badEndpoint", 400);
  const first = addrs[0].address;
  return { url, address: first, family: isIP(first) === 6 ? 6 : 4 };
}

/** The checked URL only; see resolveEndpoint. */
export async function checkEndpoint(raw: string, resolve: Resolver = defaultResolver): Promise<URL> {
  return (await resolveEndpoint(raw, resolve)).url;
}
