/** Absolute base URL for permalinks and OG tags. SITE_URL wins, then Vercel's URLs, then localhost. */
export function siteUrl(): URL {
  const explicit = process.env.SITE_URL;
  if (explicit && explicit.trim().length > 0) return new URL(explicit.trim());
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL ?? process.env.VERCEL_URL;
  if (vercel && vercel.trim().length > 0) return new URL(`https://${vercel.trim()}`);
  return new URL("http://localhost:3000");
}
