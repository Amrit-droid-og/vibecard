/**
 * Share strings for a card: permalink, badge URL and README markdown. No server imports, so
 * client components can build them from window.location.origin.
 */

import type { ScoreResult } from "./types";

/**
 * Plain-language description of the card for alt text and OG image alt. Same wording as
 * the README samples (scripts/verify-samples.ts). Lives here, not in a client component,
 * because the permalink page's generateMetadata calls it on the server.
 */
export function cardAltText(r: Pick<ScoreResult, "fullName" | "overall" | "genres" | "archetype" | "origin" | "verdict">): string {
  return `VibeCard for ${r.fullName}: overall score ${r.overall} across ${r.genres.length} genres, archetype ${r.archetype}, ${r.origin?.label ?? "origin unknown"}. ${r.verdict}`;
}

/** Path of the permalink page. */
export function permalinkPath(owner: string, repo: string): string {
  return `/card/${owner}/${repo}`;
}

/** Path of the analysis dashboard for a repo. */
export function analysisPath(owner: string, repo: string): string {
  return `/card/${owner}/${repo}/analysis`;
}

/** Path of the README badge, versioned when a hash is given. */
export function badgePath(owner: string, repo: string, version: string | null = null, kind: "score" | "origin" = "score"): string {
  return `/api/badge?repo=${owner}/${repo}${kind === "origin" ? "&type=origin" : ""}${version ? `&v=${version}` : ""}`;
}

/**
 * README snippet: the badge image linking to the permalink. Written as inline HTML, which
 * GitHub renders in Markdown files, rather than Markdown image syntax, so the copied text
 * carries no exclamation mark (copy rule 5). Unversioned, so the badge stays current.
 */
export function badgeMarkdown(origin: string, owner: string, repo: string, kind: "score" | "origin" = "score"): string {
  const alt = kind === "origin" ? `VibeCard origin estimate for ${owner}/${repo}` : `VibeCard score for ${owner}/${repo}`;
  return `<a href="${origin}${permalinkPath(owner, repo)}"><img src="${origin}${badgePath(owner, repo, null, kind)}" alt="${alt}"></a>`;
}

/** Path of the comparison page, with one or both repos filled in. */
export function comparePath(a: string | null, b: string | null = null): string {
  const q = new URLSearchParams();
  if (a) q.set("a", a);
  if (b) q.set("b", b);
  const s = q.toString().replace(/%2F/gi, "/");
  return s.length > 0 ? `/compare?${s}` : "/compare";
}

/** Repos offered as one-click samples; the same four as the README grid. */
export const SAMPLE_REPOS = ["expressjs/express", "react/react", "pallets/flask", "BurntSushi/ripgrep"] as const;

export interface ShareLink {
  id: string;
  label: string;
  href: string;
}

/** One-click share links for a permalink. Plain text, no exclamation marks. */
export function shareLinks(permalink: string, fullName: string, overall: number): ShareLink[] {
  const text = `${fullName} scores ${overall}/100 on VibeCard`;
  const u = encodeURIComponent(permalink);
  const t = encodeURIComponent(text);
  return [
    { id: "x", label: "X", href: `https://twitter.com/intent/tweet?text=${t}&url=${u}` },
    { id: "bluesky", label: "Bluesky", href: `https://bsky.app/intent/compose?text=${encodeURIComponent(`${text} ${permalink}`)}` },
    { id: "linkedin", label: "LinkedIn", href: `https://www.linkedin.com/sharing/share-offsite/?url=${u}` },
    { id: "reddit", label: "Reddit", href: `https://www.reddit.com/submit?url=${u}&title=${t}` },
    { id: "hn", label: "Hacker News", href: `https://news.ycombinator.com/submitlink?u=${u}&t=${t}` },
  ];
}
