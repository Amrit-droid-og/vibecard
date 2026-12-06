import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { GalleryReveal } from "@/components/GalleryReveal";
import { AnalysisNotes } from "@/components/AnalysisNotes";
import { UrlForm } from "@/components/UrlForm";
import gallery from "@/content/gallery.json";
import { FAQ, HERO_LINE, HERO_TITLE, STEPS } from "@/content/landing";
import { permalinkPath } from "@/lib/share";
import { applicationLd, websiteLd } from "@/lib/seo";
import { siteUrl } from "@/lib/site";

const title = "VibeCard: score any public GitHub repository";
const description =
  "Paste a public GitHub repository URL and get a shareable card that scores it across 20 genres, with the evidence behind every score. No login and no database.";
const ogAlt = "VibeCard wordmark beside an example card for pallets/flask with an overall score and 20 genre scores.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: new URL("/", siteUrl()).toString() },
  openGraph: { title, description, type: "website", siteName: "VibeCard", url: new URL("/", siteUrl()).toString(), images: [{ url: "/og.png", width: 1200, height: 630, alt: ogAlt }] },
  twitter: { card: "summary_large_image", title, description, images: [{ url: "/og.png", alt: ogAlt }] },
};

/** The preview area before anything is scored: a real card, labelled as an example. */
function ExamplePreview() {
  return (
    <figure className="mx-auto flex w-full max-w-md flex-col items-center gap-3">
      <img
        src="/preview-flask.webp"
        width={800}
        height={800}
        alt="Example VibeCard for pallets/flask: overall score 78 across 20 genres, archetype The test bunker, Made by people. Testing leads, commit activity lags."
        className="card-in aspect-square w-full rounded-2xl border border-white/10 shadow-2xl shadow-violet-950/40"
        fetchPriority="high"
      />
      <figcaption className="text-sm text-zinc-400">
        Example card for pallets/flask. Paste a repository above and your card appears here.
      </figcaption>
    </figure>
  );
}

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col px-5 pt-10 pb-20 sm:pt-16">
      <JsonLd data={[websiteLd(), applicationLd()]} />

      <section className="flex flex-col items-center text-center" aria-labelledby="hero-title">
        <h1 id="hero-title" className="max-w-3xl text-3xl font-semibold tracking-tight text-balance text-white sm:text-5xl">
          {HERO_TITLE}
        </h1>
        <p className="mt-4 max-w-2xl text-base text-zinc-300">{HERO_LINE}</p>
        <div className="mt-8 w-full">
          <h2 className="sr-only">Live preview</h2>
          <UrlForm idle={<ExamplePreview />} />
        </div>
      </section>

      <section className="mt-24 flex flex-col gap-6" aria-labelledby="gallery-title">
        <div className="flex flex-col gap-2">
          <h2 id="gallery-title" className="text-2xl font-semibold tracking-tight text-white">
            Example cards
          </h2>
          <p className="text-sm text-zinc-400">
            Real cards for {gallery.cards.length} well-known public repositories, scored on {gallery.scoredOn} from public GitHub data. Each one opens its live card, which may
            differ if the repository changed since.
          </p>
        </div>
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {gallery.cards.map((c) => {
            const [owner, repo] = c.repo.split("/");
            return (
              <li key={c.repo} className="reveal">
                <Link href={permalinkPath(owner, repo)} prefetch={false} className="group flex flex-col gap-2 rounded-xl focus-visible:outline-offset-4">
                  <img
                    src={c.image}
                    width={600}
                    height={600}
                    alt={`Example ${c.alt}`}
                    loading="lazy"
                    decoding="async"
                    className="aspect-square w-full rounded-xl border border-white/10 transition-colors group-hover:border-violet-400/60"
                  />
                  <span className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="truncate font-mono text-zinc-200">{c.repo}</span>
                    <span className="tabular-nums text-zinc-300">{c.overall}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
        <GalleryReveal />
        <AnalysisNotes depth="standard" />
      </section>

      <section className="mt-24 flex flex-col gap-6" aria-labelledby="how-title">
        <h2 id="how-title" className="text-2xl font-semibold tracking-tight text-white">
          How it works
        </h2>
        <ol className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-[#0d0d16] p-5">
              <span className="text-sm font-semibold tabular-nums text-violet-300">Step {i + 1}</span>
              <h3 className="text-base font-medium text-white">{s.title}</h3>
              <p className="text-sm leading-relaxed text-zinc-300">{s.body}</p>
            </li>
          ))}
        </ol>
        <p className="text-sm text-zinc-400">
          Every genre, pillar and origin signal is explained on the{" "}
          <Link href="/methodology" className="text-zinc-200 underline underline-offset-4 hover:text-white">
            methodology page
          </Link>
          .
        </p>
      </section>

      <section className="mt-24 flex flex-col gap-6" aria-labelledby="faq-title">
        <h2 id="faq-title" className="text-2xl font-semibold tracking-tight text-white">
          FAQ
        </h2>
        <div className="flex flex-col divide-y divide-white/10 rounded-2xl border border-white/10 bg-[#0d0d16]">
          {FAQ.map((f) => (
            <details key={f.q} className="group px-5 py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-base text-zinc-100">
                {f.q}
                <svg viewBox="0 0 20 20" width={16} height={16} aria-hidden="true" className="shrink-0 text-zinc-400 transition-transform group-open:rotate-180">
                  <path d="M5 8l5 5 5-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-zinc-300">{f.a}</p>
            </details>
          ))}
        </div>
      </section>
    </main>
  );
}
