import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clientIp } from "@/lib/ip-limit";
import { scoreRepo } from "@/lib/scoring";
import { NOW, normalFixture } from "./fixtures";

const loadCard = vi.fn(async () => ({ ...scoreRepo(normalFixture(), NOW), avatarDataUri: null }));
vi.mock("@/lib/card-data", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/card-data")>()),
  loadCard: (...args: unknown[]) => loadCard(...(args as [])),
}));

const { GET, POST } = await import("@/app/api/score/route");

let ipSeq = 1;
function nextIp(): string {
  return `203.0.113.${ipSeq++}`;
}

function request(headers: Record<string, string> = {}): NextRequest {
  return new NextRequest("http://localhost/api/score?repo=acme/widget", { headers });
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("per-IP limit on /api/score", () => {
  beforeEach(() => {
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "");
    vi.stubEnv("TURNSTILE_SECRET_KEY", "");
  });

  it("answers 10 requests from one IP and refuses the 11th with a plain 429", async () => {
    const ip = nextIp();
    for (let i = 0; i < 10; i++) {
      const res = await GET(request({ "x-real-ip": ip }));
      expect(res.status).toBe(200);
    }
    const blocked = await GET(request({ "x-real-ip": ip }));
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("content-type")).toContain("text/plain");
    expect(await blocked.text()).toMatch(/^Rate limit reached, try again in \d+ minutes?\.$/);
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThan(0);

    // A different IP keeps its own budget; POST shares the same limit.
    expect((await GET(request({ "x-real-ip": nextIp() }))).status).toBe(200);
    const post = await POST(new NextRequest("http://localhost/api/score", { method: "POST", body: JSON.stringify({ repo: "acme/widget" }), headers: { "x-real-ip": ip } }));
    expect(post.status).toBe(429);
  });

  it("ignores a forged x-forwarded-for off Vercel: one x-real-ip is one bucket", async () => {
    const ip = nextIp();
    for (let i = 0; i < 10; i++) {
      const res = await GET(request({ "x-real-ip": ip, "x-forwarded-for": `198.51.100.${i}` }));
      expect(res.status).toBe(200);
    }
    const forged = await GET(request({ "x-real-ip": ip, "x-forwarded-for": "198.51.100.250" }));
    expect(forged.status).toBe(429);
  });

  it("puts requests with no usable IP header in one shared bucket", async () => {
    for (let i = 0; i < 10; i++) {
      expect((await GET(request({ "x-forwarded-for": `192.0.2.${i}` }))).status).toBe(200);
    }
    expect((await GET(request({ "x-forwarded-for": "192.0.2.200" }))).status).toBe(429);
  });
});

describe("client IP trust boundary", () => {
  const h = (init: Record<string, string>) => new Headers(init);

  it("reads x-forwarded-for only on Vercel", () => {
    const headers = h({ "x-forwarded-for": " 198.51.100.7 , 10.0.0.1", "x-real-ip": "203.0.113.9" });
    expect(clientIp(headers, { VERCEL: "1" } as unknown as NodeJS.ProcessEnv)).toBe("198.51.100.7");
    expect(clientIp(headers, {} as unknown as NodeJS.ProcessEnv)).toBe("203.0.113.9");
    expect(clientIp(h({ "x-forwarded-for": "198.51.100.7" }), {} as unknown as NodeJS.ProcessEnv)).toBe("unknown");
  });

  it("honours x-forwarded-for on Vercel: different first entries get different buckets", async () => {
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "site-key");
    vi.stubEnv("TURNSTILE_SECRET_KEY", "secret-key");
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ success: true }), { status: 200 }));
    const a = nextIp();
    for (let i = 0; i < 10; i++) {
      expect((await GET(request({ "x-forwarded-for": `${a}, 10.0.0.1`, "x-turnstile-token": "t" }))).status).toBe(200);
    }
    expect((await GET(request({ "x-forwarded-for": `${a}, 10.0.0.2`, "x-turnstile-token": "t" }))).status).toBe(429);
    expect((await GET(request({ "x-forwarded-for": `${nextIp()}, 10.0.0.1`, "x-turnstile-token": "t" }))).status).toBe(200);
  });
});

describe("production guard", () => {
  it("refuses with a plain 500 in production when the Turnstile secret is unset", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("TURNSTILE_SECRET_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "site-key");
    loadCard.mockClear();
    const res = await GET(request({ "x-real-ip": nextIp() }));
    expect(res.status).toBe(500);
    expect(res.headers.get("content-type")).toContain("text/plain");
    expect(await res.text()).toBe("Server misconfigured");
    expect(loadCard).not.toHaveBeenCalled();
  });

  it("refuses on Vercel even outside a production build", async () => {
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("TURNSTILE_SECRET_KEY", "");
    const res = await GET(request({ "x-forwarded-for": nextIp() }));
    expect(res.status).toBe(500);
    expect(await res.text()).toBe("Server misconfigured");
  });

  it("runs normally in development with the Turnstile secret unset", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("TURNSTILE_SECRET_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "");
    const res = await GET(request({ "x-real-ip": nextIp() }));
    expect(res.status).toBe(200);
    const json = (await res.json()) as { ok: boolean; v: string | null };
    expect(json.ok).toBe(true);
    expect(json.v).toMatch(/^[0-9a-f]{12}$/);
  });
});

describe("Turnstile on /api/score", () => {
  let siteverify: { token: string | null }[] = [];

  beforeEach(() => {
    siteverify = [];
    loadCard.mockClear();
    vi.stubEnv("VERCEL", "");
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      if (String(url).startsWith("https://challenges.cloudflare.com/turnstile/v0/siteverify")) {
        const body = new URLSearchParams(String(init?.body));
        siteverify.push({ token: body.get("response") });
        return new Response(JSON.stringify({ success: body.get("response") === "good-token" }), { status: 200 });
      }
      return new Response("not mocked", { status: 404 });
    });
  });

  function configure() {
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "site-key");
    vi.stubEnv("TURNSTILE_SECRET_KEY", "secret-key");
  }

  it("returns 400 with a plain body when the token is missing, before any GitHub work", async () => {
    configure();
    const res = await GET(request({ "x-real-ip": nextIp() }));
    expect(res.status).toBe(400);
    expect(await res.text()).toBe("Verification failed.");
    expect(loadCard).not.toHaveBeenCalled();
  });

  it("returns 400 when Cloudflare rejects the token", async () => {
    configure();
    const res = await GET(request({ "x-real-ip": nextIp(), "x-turnstile-token": "bad-token" }));
    expect(res.status).toBe(400);
    expect(await res.text()).toBe("Verification failed.");
    expect(siteverify).toEqual([{ token: "bad-token" }]);
    expect(loadCard).not.toHaveBeenCalled();
  });

  it("scores when Cloudflare accepts the token", async () => {
    configure();
    const res = await GET(request({ "x-real-ip": nextIp(), "x-turnstile-token": "good-token" }));
    expect(res.status).toBe(200);
    expect(loadCard).toHaveBeenCalledTimes(1);
  });

  it("skips the check entirely when the keys are unset outside production", async () => {
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "");
    vi.stubEnv("TURNSTILE_SECRET_KEY", "");
    const res = await GET(request({ "x-real-ip": nextIp() }));
    expect(res.status).toBe(200);
    expect(siteverify).toEqual([]);
  });
});
