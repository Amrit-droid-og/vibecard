/**
 * URLs for the permalink page. The page computes the card (and its hash) on the server, so
 * the image URL is versioned in the first HTML response without any client-side call.
 */

import { siteUrl } from "./site";

/** Relative image path for a card, versioned when a hash is given. */
export function cardImagePath(owner: string, repo: string, version: string | null): string {
  return `/api/card?repo=${owner}/${repo}${version ? `&v=${version}` : ""}`;
}

/** Absolute og:image URL. With a version it changes only when the card content changes. */
export function cardImageUrl(owner: string, repo: string, version: string | null): string {
  return new URL(cardImagePath(owner, repo, version), siteUrl()).toString();
}
