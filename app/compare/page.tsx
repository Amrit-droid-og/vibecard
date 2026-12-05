import type { Metadata } from "next";
import Link from "next/link";
import { CompareView } from "@/components/CompareView";
import { compareCards, compareSummary } from "@/lib/compare";
import { type Side, firstParam as first, resolveSide } from "@/lib/compare-data";
import { SAMPLE_REPOS, comparePath, permalinkPath } from "@/lib/share";

export const dynamic = "force-dynamic";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  const q = await searchParams;
  const a = first(q.a);
  const b = first(q.b);
  const title = a && b ? `Compare ${a} and ${b} - VibeCard` : "Compare two repos - VibeCard";
  return {
    title,
    description: "Two public GitHub repos side by side across 20 genres, with origin estimates, the evidence for each score and the widest gaps.",
    robots: { index: false },
  };
}

function Field({ name, label, side, placeholder }: { name: "a" | "b"; label: string; side: Side; placeholder: string }) {
  const error = side.kind === "error" ? side.message : null;
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
      <label htmlFor={`compare-${name}`} className="text-xs text-zinc-500">
        {label}
      </label>
      <input
        id={`compare-${name}`}
        name={name}
        type="text"
        inputMode="url"
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        defaultValue={side.input}
        placeholder={placeholder}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `compare-${name}-error` : undefined}
        className={`h-11 rounded-xl border bg-black/40 px-3 font-mono text-sm text-zinc-100 placeholder:text-zinc-600 focus:ring-2 focus:ring-violet-500/30 focus:outline-none ${
          error ? "border-red-500/50" : "border-white/10 focus:border-violet-500"
        }`}
      />
      {error ? (
        <p id={`compare-${name}-error`} className="text-xs text-red-400">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export default async function ComparePage({ searchParams }: { searchParams: SearchParams }) {
  const q = await searchParams;
  const [a, b] = await Promise.all([resolveSide(first(q.a)), resolveSide(first(q.b))]);
  const both = a.kind === "card" && b.kind === "card" ? { a: a.result, b: b.result } : null;
  const comparison = both ? compareCards(both.a, both.b) : null;
  const single = both === null ? (a.kind === "card" ? a : b.kind === "card" ? b : null) : null;

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-5 pt-6 pb-20 sm:pt-10">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">Compare two repos</h1>
        <p className="text-sm text-zinc-400">Scores, origin estimates and the evidence for each of the 20 standard genres, side by side. Heuristic estimates from public data.</p>
      </div>

      <form action="/compare" method="get" className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <Field name="a" label="Repo A" side={a} placeholder="owner/repo" />
        <Field name="b" label="Repo B" side={b} placeholder="owner/repo" />
        <button
          type="submit"
          className="h-11 rounded-xl bg-violet-600 px-6 text-sm font-medium text-white transition-colors hover:bg-violet-500 focus-visible:ring-2 focus-visible:ring-violet-300 focus-visible:outline-none sm:mt-[22px]"
        >
          Compare
        </button>
      </form>

      {both && comparison ? (
        <>
          <CompareView a={both.a} b={both.b} comparison={comparison} summary={compareSummary(both.a, both.b, comparison)} />
          <Link href={comparePath(both.b.fullName, both.a.fullName)} prefetch={false} className="self-start text-sm text-zinc-400 underline underline-offset-4 hover:text-zinc-200">
            Swap A and B
          </Link>
        </>
      ) : single ? (
        <p className="text-sm text-zinc-400">
          {single.result.fullName} scores {single.result.overall} overall.{" "}
          {a.kind === "empty" || b.kind === "empty" ? "Enter a second repo to compare." : "Fix the other repo to compare."}{" "}
          <Link href={permalinkPath(single.result.owner, single.result.repo)} prefetch={false} className="underline underline-offset-4 hover:text-zinc-200">
            Open its card
          </Link>
        </p>
      ) : a.kind === "empty" && b.kind === "empty" ? (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-zinc-500">Try</span>
          {[
            [SAMPLE_REPOS[0], SAMPLE_REPOS[2]],
            [SAMPLE_REPOS[1], SAMPLE_REPOS[3]],
          ].map(([x, y]) => (
            <Link
              key={`${x}-${y}`}
              href={comparePath(x, y)}
              prefetch={false}
              className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 font-mono text-xs text-zinc-300 transition-colors hover:border-violet-400/60 hover:text-white"
            >
              {x} and {y}
            </Link>
          ))}
        </div>
      ) : null}
    </main>
  );
}
