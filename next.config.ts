import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep the renderer out of the bundle so it can load its wasm from node_modules.
  serverExternalPackages: ["@vercel/og"],
  // The card route reads the font from /assets at request time.
  outputFileTracingIncludes: {
    "/api/card": ["./assets/**/*"],
  },
  poweredByHeader: false,
};

export default nextConfig;
