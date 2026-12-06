/**
 * One HTTPS POST to a custom endpoint, connected to an address that already passed the
 * public-address check. fetch would resolve the hostname again at connect time, so a name
 * that answered with a public address for the check could answer with an internal one for
 * the request (DNS rebinding). Here the socket's lookup always returns the checked address;
 * TLS still verifies the certificate against the hostname. No redirects are followed, the
 * reply is capped, and the whole exchange has one deadline.
 */

import { request } from "node:https";
import type { LookupFunction } from "node:net";
import { ByokError } from "./errors";

export interface PinnedTarget {
  url: URL;
  address: string;
  family: 4 | 6;
}

export interface PinnedReply {
  status: number;
  text: string;
}

export function pinnedPost(target: PinnedTarget, headers: Record<string, string>, body: string, timeoutMs: number, maxBytes: number): Promise<PinnedReply> {
  const lookup: LookupFunction = (_host, options, callback) => {
    const cb = callback as (...args: unknown[]) => void;
    if ((options as { all?: boolean }).all) cb(null, [{ address: target.address, family: target.family }]);
    else cb(null, target.address, target.family);
  };
  return new Promise((resolve, reject) => {
    let settled = false;
    const done = (fn: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn();
    };
    const req = request(
      {
        protocol: "https:",
        hostname: target.url.hostname.replace(/^\[|\]$/g, ""),
        port: target.url.port || 443,
        path: `${target.url.pathname}${target.url.search}`,
        method: "POST",
        headers: { ...headers, "Content-Length": Buffer.byteLength(body).toString() },
        lookup,
      },
      (res) => {
        const chunks: Buffer[] = [];
        let size = 0;
        res.on("data", (c: Buffer) => {
          size += c.length;
          if (size > maxBytes) {
            req.destroy();
            done(() => reject(new ByokError("badReply", 502)));
            return;
          }
          chunks.push(c);
        });
        res.on("end", () => done(() => resolve({ status: res.statusCode ?? 0, text: Buffer.concat(chunks).toString("utf8") })));
        res.on("error", () => done(() => reject(new ByokError("failed", 502))));
      },
    );
    const timer = setTimeout(() => {
      req.destroy();
      done(() => reject(new ByokError("timeout", 504)));
    }, timeoutMs);
    req.on("error", () => done(() => reject(new ByokError("failed", 502))));
    req.end(body);
  });
}
