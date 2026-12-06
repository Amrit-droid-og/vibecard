import { createServer, type Server } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { pinnedPost } from "@/lib/byok/pinned";

/**
 * pinnedPost must connect to the checked address, not to whatever the hostname resolves to
 * at connect time. The hostname here cannot resolve at all (.invalid), so reaching the
 * local server proves the lookup is pinned; the TLS ClientHello carrying the hostname (SNI)
 * proves certificate checks still run against the name, not the address.
 */

let server: Server;
let port = 0;
const seen: Buffer[] = [];

beforeAll(async () => {
  server = createServer((socket) => {
    socket.once("data", (d: Buffer) => {
      seen.push(d);
      socket.destroy();
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
  const addr = server.address();
  port = typeof addr === "object" && addr ? addr.port : 0;
});

afterAll(() => {
  server.close();
});

describe("pinnedPost", () => {
  it("connects to the pinned address and keeps the hostname for TLS", async () => {
    const target = { url: new URL(`https://pinned-host.invalid:${port}/v1/chat/completions`), address: "127.0.0.1", family: 4 as const };
    await expect(pinnedPost(target, { Authorization: "Bearer secret-key-123456" }, "{}", 3000, 1000)).rejects.toThrow("The provider request failed");
    expect(seen.length).toBe(1);
    const hello = seen[0].toString("latin1");
    expect(hello.charCodeAt(0)).toBe(0x16); // TLS handshake record
    expect(hello).toContain("pinned-host.invalid");
    // Nothing secret goes out before the TLS handshake completes.
    expect(hello).not.toContain("secret-key-123456");
  });

  it("gives up at the deadline", async () => {
    const silent = createServer(() => undefined);
    await new Promise<void>((r) => silent.listen(0, "127.0.0.1", () => r()));
    const a = silent.address();
    const p = typeof a === "object" && a ? a.port : 0;
    const target = { url: new URL(`https://slow.invalid:${p}/v1`), address: "127.0.0.1", family: 4 as const };
    await expect(pinnedPost(target, {}, "{}", 150, 1000)).rejects.toThrow("did not answer in time");
    silent.close();
  });
});
