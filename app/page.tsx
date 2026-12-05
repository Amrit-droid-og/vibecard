import { UrlForm } from "@/components/UrlForm";
import { GENRES } from "@/lib/scoring";

/** What each genre reads, in the order the card draws them. */
const WHAT_IT_READS: Record<string, string> = {
  heat: "Recent pushes, commits in the last 30 days and pull request merge time.",
  "pattern-originality": "Template leftovers, file type variety and unconventional folders.",
  "security-posture": "Security policy, update bot, code scanning, lockfile and known advisories.",
  "doc-gospel": "README length and code blocks, license, docs, examples, contributing guide.",
  "test-signal": "Test files per source file, CI and coverage config.",
  "community-pulse": "Distinct recent committers, issue close time and discussions.",
  "abandonment-risk": "Time since the last commit, stale issues, dependency upkeep. 100 means no risk.",
  "code-aesthetics": "Lint and formatter config, file naming consistency and file size.",
  "tooling-currency": "Age of the dependency releases in use and the framework major version.",
  "hype-cycle": "Stars per day since creation and forks per star.",
  maintainability: "Source file sizes, TODO density and lines per function.",
  "chaos-factor": "Language sprawl, contradicting configs and stray files. Not part of overall.",
};

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col px-5 pt-10 pb-20 sm:pt-16">
      <section className="flex flex-col items-center text-center">
        <h1 className="max-w-3xl text-3xl font-semibold tracking-tight text-balance text-white sm:text-5xl">Score a GitHub repo across 12 genres</h1>
        <p className="mt-4 max-w-xl text-sm text-zinc-400 sm:text-base">
          Paste a public repo URL or owner/repo. You get a 1200x1200 card, a permalink, a README badge and the evidence behind every score.
        </p>
        <div className="mt-8 w-full">
          <UrlForm />
        </div>
      </section>

      <section className="mt-24" aria-labelledby="genres">
        <h2 id="genres" className="text-sm font-medium text-zinc-300">
          What the 12 genres read
        </h2>
        <dl className="mt-5 grid grid-cols-1 gap-px overflow-hidden rounded-2xl border border-white/5 bg-white/5 sm:grid-cols-2 lg:grid-cols-3">
          {GENRES.map((g) => (
            <div key={g.id} className="flex flex-col gap-1 bg-[#0d0d16] p-4">
              <dt className="text-sm text-zinc-200">{g.label}</dt>
              <dd className="text-xs leading-relaxed text-zinc-500">{WHAT_IT_READS[g.id]}</dd>
            </div>
          ))}
        </dl>
      </section>
    </main>
  );
}
