import type { MetadataRoute } from "next";
import { EXPLORE_REPOS } from "@/lib/explore";
import { SAMPLE_REPOS, analysisPath, permalinkPath } from "@/lib/share";
import { siteUrl } from "@/lib/site";

/** Home, the static pages, and the card and analysis pages of the samples and explore repos. */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  const at = (p: string) => new URL(p, base).toString();
  return [
    { url: at("/"), changeFrequency: "weekly", priority: 1 },
    { url: at("/methodology"), changeFrequency: "monthly", priority: 0.7 },
    { url: at("/explore"), changeFrequency: "weekly", priority: 0.7 },
    { url: at("/compare"), changeFrequency: "monthly", priority: 0.5 },
    ...[...new Set([...SAMPLE_REPOS, ...EXPLORE_REPOS])].flatMap((r) => {
      const [owner, repo] = r.split("/");
      return [
        { url: at(permalinkPath(owner, repo)), changeFrequency: "daily" as const, priority: 0.6 },
        { url: at(analysisPath(owner, repo)), changeFrequency: "daily" as const, priority: 0.5 },
      ];
    }),
  ];
}
