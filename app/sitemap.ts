import type { MetadataRoute } from "next";
import { SAMPLE_REPOS, permalinkPath } from "@/lib/share";
import { siteUrl } from "@/lib/site";

/** The landing page and the four sample permalinks. Never cards that visitors generate. */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  const at = (p: string) => new URL(p, base).toString();
  return [
    { url: at("/"), changeFrequency: "weekly", priority: 1 },
    ...SAMPLE_REPOS.map((r) => {
      const [owner, repo] = r.split("/");
      return { url: at(permalinkPath(owner, repo)), changeFrequency: "daily" as const, priority: 0.6 };
    }),
  ];
}
