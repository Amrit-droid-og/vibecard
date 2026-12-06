import type { Metadata } from "next";
import { AnalysisNotes } from "@/components/ReportPanels";
import { UrlForm } from "@/components/UrlForm";
import { ALL_GENRE_IDS, GENRE_INFO, PILLARS } from "@/lib/genres";
import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { applicationLd, websiteLd } from "@/lib/seo";
import { siteUrl } from "@/lib/site";

const description =
  "Score any public GitHub repo across 20 genres in six pillars, with an origin estimate, evidence for every score and concrete improvements. Add your own AI key for a 32-genre deep pass.";

export const metadata: Metadata = {
  title: "VibeCard: score a GitHub repo across 20 genres",
  description,
  alternates: { canonical: new URL("/", siteUrl()).toString() },
  openGraph: {
    title: "VibeCard: score a GitHub repo across 20 genres",
    description,
    type: "website",
    siteName: "VibeCard",
    images: [{ url: "/og.png", width: 1200, height: 1200, alt: "A sample VibeCard: overall score, six pillar radar, 20 genre scores and an origin label." }],
  },
  twitter: { card: "summary_large_image", title: "VibeCard: score a GitHub repo across 20 genres", description, images: ["/og.png"] },
};

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col px-5 pt-10 pb-20 sm:pt-16">
      <JsonLd data={[websiteLd(), applicationLd()]} />
      <section className="flex flex-col items-center text-center">
        <h1 className="max-w-3xl text-3xl font-semibold tracking-tight text-balance text-white sm:text-5xl">Score a GitHub repo across 20 genres</h1>
        <p className="mt-4 max-w-2xl text-sm text-zinc-400 sm:text-base">
          Paste a public repo URL or owner/repo. You get a 1200x1200 card, a vibe-coded or made by people estimate, the evidence behind every score, a ranked list of
          fixes and a prompt to hand them to your coding assistant. Every repo also gets a full analysis dashboard.
        </p>
        <div className="mt-8 w-full">
          <UrlForm />
        </div>
      </section>

      <section className="mt-20 flex flex-col gap-4" aria-label="How to read the scores">
        <AnalysisNotes depth="standard" />
      </section>

      <section className="mt-16" aria-labelledby="genres">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="genres" className="text-sm font-medium text-zinc-300">
            What the 32 genres read
          </h2>
          <p className="text-xs text-zinc-500">
            20 run for everyone without a key. 12 marked deep need your own AI key.{" "}
            <Link href="/methodology" className="underline underline-offset-4 hover:text-zinc-300">How each one is scored</Link>
          </p>
        </div>
        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {PILLARS.map((p) => (
            <section key={p.id} className="rounded-2xl border border-white/5 bg-[#0d0d16] p-4" aria-labelledby={`home-pillar-${p.id}`}>
              <h3 id={`home-pillar-${p.id}`} className="mb-3 text-xs font-medium tracking-wide text-zinc-400 uppercase">
                {p.label}
              </h3>
              <dl className="flex flex-col gap-3">
                {ALL_GENRE_IDS.filter((id) => GENRE_INFO[id].pillar === p.id).map((id) => (
                  <div key={id} className="flex flex-col gap-0.5">
                    <dt className="text-sm text-zinc-200">
                      {GENRE_INFO[id].label}
                      {GENRE_INFO[id].pass === "deep" ? <span className="ml-2 rounded border border-violet-400/30 px-1 text-[10px] text-violet-300">deep</span> : null}
                    </dt>
                    <dd className="text-xs leading-relaxed text-zinc-500">{GENRE_INFO[id].reads}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </section>
    </main>
  );
}
