import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { EXPLORE_GROUPS } from "@/lib/explore";
import { breadcrumbLd } from "@/lib/seo";
import { analysisPath, comparePath, permalinkPath } from "@/lib/share";
import { siteUrl } from "@/lib/site";

const title = "Explore GitHub repo scores - VibeCard";
const description = "Score cards and full analysis for popular open source repos in JavaScript, TypeScript, Python, Rust and Go, with one-click comparisons.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: new URL("/explore", siteUrl()).toString() },
  openGraph: { title, description, type: "website", siteName: "VibeCard", images: ["/og.png"] },
  twitter: { card: "summary_large_image", title, description, images: ["/og.png"] },
};

export default function ExplorePage() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-5 pt-8 pb-20">
      <JsonLd data={breadcrumbLd([["VibeCard", "/"], ["Explore", "/explore"]])} />
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight text-white">Explore repo scores</h1>
        <p className="text-sm text-zinc-400">{description} Each card is computed when you open it and stays the same for the rest of the UTC day.</p>
      </header>
      {EXPLORE_GROUPS.map((g) => (
        <section key={g.label} aria-labelledby={`g-${g.label}`} className="flex flex-col gap-3">
          <h2 id={`g-${g.label}`} className="text-sm font-medium text-zinc-300">{g.label}</h2>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {g.repos.map((r, i) => {
              const [owner, repo] = r.split("/");
              const rival = g.repos[(i + 1) % g.repos.length];
              return (
                <li key={r} className="flex flex-col gap-1.5 rounded-xl border border-white/5 bg-[#0d0d16] px-4 py-3">
                  <Link href={permalinkPath(owner, repo)} prefetch={false} className="font-mono text-sm text-zinc-100 hover:text-violet-300">{r}</Link>
                  <span className="flex gap-3 text-xs text-zinc-400">
                    <Link href={analysisPath(owner, repo)} prefetch={false} className="hover:text-zinc-300">Analysis</Link>
                    <Link href={comparePath(r, rival)} prefetch={false} className="hover:text-zinc-300">Compare with {rival.split("/")[1]}</Link>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </main>
  );
}
