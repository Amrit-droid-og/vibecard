import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { ACCURACY_NOTE, depthNote } from "@/lib/export";
import { ALL_GENRE_IDS, GENRE_INFO, PILLARS } from "@/lib/genres";
import { articleLd, breadcrumbLd } from "@/lib/seo";
import { siteUrl } from "@/lib/site";

const title = "How VibeCard scores a GitHub repo - methodology";
const description =
  "How the 20 standard genres, the 12 deep pass genres, the six pillars, the overall score and the vibe-coded or made by people estimate are computed, and where each one can be wrong.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: new URL("/methodology", siteUrl()).toString() },
  openGraph: { title, description, type: "article", siteName: "VibeCard", images: ["/og.png"] },
  twitter: { card: "summary_large_image", title, description, images: ["/og.png"] },
};

const ORIGIN_SIGNALS: [string, string][] = [
  ["AI tool trailers", "Co-author and generated-by lines that coding tools add to the commits they write, across the last 30 commits."],
  ["Assistant config files", "Instruction files and folders that configure a coding assistant for the repo."],
  ["Session leftovers", "Planning, summary and report documents at the root or one folder down."],
  ["Commit shape", "Bulleted and long commit bodies, very large commits, and added lines per active day from one to three authors."],
  ["Low churn", "Code that is added and rarely deleted or rewritten."],
  ["Young, large and solo", "Under 180 days old, 150 or more source files, one or two authors."],
  ["README and source style", "Pictograph headings, bold colon bullets and em dashes in the README; pictographs in code and comments that narrate the next line."],
  ["Signs of people", "Short or informal commit subjects, reviewed pull requests, a wide author base and a start date before 2022 all pull the estimate toward made by people."],
];

export default function MethodologyPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-10 px-5 pt-8 pb-20 text-sm leading-relaxed text-zinc-300">
      <JsonLd data={[articleLd(title, description, "/methodology"), breadcrumbLd([["VibeCard", "/"], ["Methodology", "/methodology"]])]} />
      <header className="flex flex-col gap-3">
        <h1 className="text-3xl font-semibold tracking-tight text-white">How VibeCard scores a repo</h1>
        <p className="text-zinc-400">{description}</p>
      </header>

      <section className="flex flex-col gap-3" aria-labelledby="data">
        <h2 id="data" className="text-lg font-medium text-white">Data</h2>
        <p>
          The standard pass reads public data only: one batched GitHub GraphQL query (repo metadata, the last 30 commits with sizes, issues, pull requests, releases
          and tags, the file tree, the README and workflow files), the deps.dev index for dependency releases and advisories, and a fixed sample of source files.
          Nothing is stored. Scores are computed against UTC midnight, so a card is the same for everyone within a UTC day and changes when the repo&apos;s GitHub data
          changes.
        </p>
      </section>

      <section className="flex flex-col gap-3" aria-labelledby="overall">
        <h2 id="overall" className="text-lg font-medium text-white">Overall score and pillars</h2>
        <p>
          Every genre scores 0 to 100, higher is better. The overall score is the mean of 19 standard genres; chaos factor is reported as it is and left out, because
          more chaos is neither better nor worse. The deep pass averages 31 genres. A genre whose data source did not answer scores a neutral 50 and is marked not
          scored. The radar groups genres into six pillars, each the mean of its genres.
        </p>
      </section>

      {PILLARS.map((p) => (
        <section key={p.id} className="flex flex-col gap-3" aria-labelledby={`p-${p.id}`}>
          <h2 id={`p-${p.id}`} className="text-lg font-medium text-white">{p.label} pillar</h2>
          <dl className="flex flex-col gap-3">
            {ALL_GENRE_IDS.filter((id) => GENRE_INFO[id].pillar === p.id).map((id) => (
              <div key={id} className="flex flex-col gap-0.5">
                <dt className="font-medium text-zinc-100">
                  {GENRE_INFO[id].label}
                  {GENRE_INFO[id].pass === "deep" ? <span className="ml-2 rounded border border-violet-400/30 px-1 text-[10px] text-violet-300">deep pass</span> : null}
                </dt>
                <dd className="text-zinc-400">{GENRE_INFO[id].reads}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}

      <section className="flex flex-col gap-3" aria-labelledby="origin">
        <h2 id="origin" className="text-lg font-medium text-white">Vibe-coded or made by people</h2>
        <p>
          The origin estimate adds and removes points for each signal below; 40 or more reads as vibe-coded. Bot commits, merges, reverts and dependency bumps are left
          out of every commit measure. In a repo started before 2022, the workflow signals (trailers, config files, leftover docs, commit bodies) count half, because they
          describe recent habits rather than how most of the code was written. The analysis page lists every signal and its points for each repo.
        </p>
        <dl className="flex flex-col gap-3">
          {ORIGIN_SIGNALS.map(([k, v]) => (
            <div key={k} className="flex flex-col gap-0.5">
              <dt className="font-medium text-zinc-100">{k}</dt>
              <dd className="text-zinc-400">{v}</dd>
            </div>
          ))}
        </dl>
        <p>
          The deep pass refines the estimate with a model&apos;s reading of sampled code, weighted equally with these signals. Checked against 25 public repos with known
          histories, the standard pass labelled 24 correctly. A repo whose only sign of AI tools was a commit trailer reads as made by people once those trailers stop,
          and a hand-written repo with a generated-style README can lean the other way.
        </p>
      </section>

      <section className="flex flex-col gap-3" aria-labelledby="tips">
        <h2 id="tips" className="text-lg font-medium text-white">Improvement tips</h2>
        <p>
          Genres below 80 get one concrete action each. Tips are ranked by the estimated change to the overall score, using the same weights as the scoring, and the
          improvement prompt turns the top tips into a brief for a coding assistant.
        </p>
      </section>

      <section className="flex flex-col gap-3" aria-labelledby="limits">
        <h2 id="limits" className="text-lg font-medium text-white">Limits</h2>
        <p>{depthNote("standard")}</p>
        <p>{ACCURACY_NOTE}</p>
      </section>

      <div className="flex flex-wrap gap-3">
        <Link href="/" className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium text-white hover:bg-violet-500">Score a repo</Link>
        <Link href="/explore" className="rounded-lg border border-white/10 px-4 py-2 text-sm text-zinc-200 hover:border-violet-400/60">Explore popular repos</Link>
      </div>
    </main>
  );
}
