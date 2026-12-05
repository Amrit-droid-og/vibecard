/**
 * Share strings for a card: permalink, badge URL and README markdown. No server imports, so
 * client components can build them from window.location.origin.
 */

/** Path of the permalink page. */
export function permalinkPath(owner: string, repo: string): string {
  return `/card/${owner}/${repo}`;
}

/** Path of the README badge, versioned when a hash is given. */
export function badgePath(owner: string, repo: string, version: string | null = null): string {
  return `/api/badge?repo=${owner}/${repo}${version ? `&v=${version}` : ""}`;
}

/**
 * README snippet: the badge image linking to the permalink. Written as inline HTML, which
 * GitHub renders in Markdown files, rather than Markdown image syntax, so the copied text
 * carries no exclamation mark (copy rule 5). Unversioned, so the badge stays current.
 */
export function badgeMarkdown(origin: string, owner: string, repo: string): string {
  return `<a href="${origin}${permalinkPath(owner, repo)}"><img src="${origin}${badgePath(owner, repo)}" alt="VibeCard score for ${owner}/${repo}"></a>`;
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
