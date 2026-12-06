/**
 * Schema.org structured data and shared SEO strings. Pure; the pages render the objects
 * through components/JsonLd.tsx. No ratings or reviews markup: the scores are the
 * product's own estimates, not reviews, and are described as such.
 */

import { siteUrl } from "./site";
import type { ScoreResult } from "./types";

export const SITE_NAME = "VibeCard";
export const SITE_TAGLINE = "Score any public GitHub repo across 20 genres";
export const SITE_DESCRIPTION =
  "Free GitHub repository analysis: a shareable score card across 20 genres in six pillars, a vibe-coded or made by people estimate, the evidence for every score and a ranked list of fixes.";

const abs = (path: string) => new URL(path, siteUrl()).toString();

export function websiteLd(): object {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE_NAME,
    url: abs("/"),
    description: SITE_DESCRIPTION,
  };
}

export function applicationLd(): object {
  return {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: SITE_NAME,
    url: abs("/"),
    applicationCategory: "DeveloperApplication",
    operatingSystem: "Any",
    browserRequirements: "Requires a modern web browser",
    isAccessibleForFree: true,
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    description: SITE_DESCRIPTION,
    featureList: [
      "Repository score across 20 genres in six pillars",
      "Vibe-coded or made by people estimate with the signals behind it",
      "Evidence line for every score",
      "Ranked improvement tips and a copy-ready improvement prompt",
      "README badge and side-by-side comparison",
      "Optional 32-genre deep pass with your own AI key",
    ],
  };
}

/** The repo a card or analysis page is about, as SoftwareSourceCode, inside a WebPage. */
export function repoAnalysisLd(r: ScoreResult, pageUrl: string): object {
  return {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: `${r.fullName} repository analysis`,
    url: pageUrl,
    dateModified: r.asOf,
    description: `${r.fullName} scores ${r.overall}/100 across ${r.genres.length} genres. ${r.verdict}`,
    primaryImageOfPage: abs(`/api/card?repo=${r.owner}/${r.repo}`),
    isPartOf: { "@type": "WebSite", name: SITE_NAME, url: abs("/") },
    about: {
      "@type": "SoftwareSourceCode",
      name: r.repo,
      codeRepository: `https://github.com/${r.fullName}`,
      author: { "@type": "Organization", name: r.owner, url: `https://github.com/${r.owner}` },
    },
  };
}

/** Breadcrumbs from [label, path] pairs. */
export function breadcrumbLd(items: [string, string][]): object {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: abs(path) })),
  };
}

export function articleLd(title: string, description: string, path: string): object {
  return {
    "@context": "https://schema.org",
    "@type": "TechArticle",
    headline: title,
    description,
    url: abs(path),
    isPartOf: { "@type": "WebSite", name: SITE_NAME, url: abs("/") },
  };
}
