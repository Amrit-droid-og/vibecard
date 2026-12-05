import type { MetadataRoute } from "next";
import { SAMPLE_REPOS, permalinkPath } from "@/lib/share";
import { siteUrl } from "@/lib/site";

/** Home, compare and the sample permalinks. Cards for other repos are found through links. */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  const at = (p: string) => new URL(p, base).toString();
  return [
    { url: at("/"), changeFrequency: "weekly", priority: 1 },
    { url: at("/compare"), changeFrequency: "monthly", priority: 0.5 },
    ...SAMPLE_REPOS.map((r) => {
      const [owner, repo] = r.split("/");
      return { url: at(permalinkPath(owner, repo)), changeFrequency: "daily" as const, priority: 0.6 };
    }),
  ];
}
