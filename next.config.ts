import type { NextConfig } from "next";

const dev = process.env.NODE_ENV === "development";

/**
 * Content Security Policy for pages. Scripts: this origin plus Cloudflare Turnstile; inline
 * is needed for the framework's bootstrap and the JSON-LD blocks. No third-party fetches
 * from the browser: the deep pass posts to /api/deep, never to a provider directly.
 */
const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  `connect-src 'self'${dev ? " ws:" : ""}`,
  "frame-src https://challenges.cloudflare.com",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  ...(dev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const SECURITY_HEADERS = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  async headers() {
    return [
      { source: "/:path*", headers: SECURITY_HEADERS },
      // Pages get the CSP and frame protection; API images and badges set their own.
      { source: "/((?!api/).*)", headers: [{ key: "Content-Security-Policy", value: CSP }, { key: "X-Frame-Options", value: "DENY" }] },
    ];
  },
  // Keep the renderer out of the bundle so it can load its wasm from node_modules.
  serverExternalPackages: ["@vercel/og"],
  // The card route reads the font from /assets at request time.
  outputFileTracingIncludes: {
    "/api/card": ["./assets/**/*"],
  },
  poweredByHeader: false,
};

export default nextConfig;
