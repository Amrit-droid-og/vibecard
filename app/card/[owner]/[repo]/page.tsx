import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/JsonLd";
import { VibeCardPreview } from "@/components/VibeCardPreview";
import { loadCard, publicResult } from "@/lib/card-data";
import { cardVersion } from "@/lib/card-hash";
import { NotFoundError, toUserError } from "@/lib/errors";
import { parseRepoInput } from "@/lib/github";
import { cardImagePath, cardImageUrl } from "@/lib/permalink";
import { breadcrumbLd, repoAnalysisLd } from "@/lib/seo";
import { analysisPath, cardAltText, permalinkPath } from "@/lib/share";
import { pageCallerIp } from "@/lib/request-ip";
import { siteUrl } from "@/lib/site";
import type { ScoreResult } from "@/lib/types";

export const dynamic = "force-dynamic";

interface Params {
  owner: string;
  repo: string;
}

/** Validates the path segments before any GitHub work. */
function slug(params: Params): Params | null {
  try {
    const { owner, repo } = parseRepoInput(`${decodeURIComponent(params.owner)}/${decodeURIComponent(params.repo)}`);
    return { owner, repo };
  } catch {
    return null;
  }
}

type Loaded = { kind: "card"; result: ScoreResult; version: string | null } | { kind: "missing" } | { kind: "error"; message: string };

/**
 * The card for this permalink, computed on the server. loadCard caches per repo per UTC
 * day and collapses concurrent calls, so metadata and page share one GitHub fetch.
 */
async function load(s: Params): Promise<Loaded> {
  try {
    const card = await loadCard(`${s.owner}/${s.repo}`, { ip: await pageCallerIp() });
    return { kind: "card", result: publicResult(card), version: cardVersion(card) };
  } catch (err) {
    if (err instanceof NotFoundError) return { kind: "missing" };
    return { kind: "error", message: toUserError(err).message };
  }
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const s = slug(await params);
  if (s === null) return { title: "Repo not found - VibeCard" };
  const loaded = await load(s);
  if (loaded.kind === "missing") return { title: "Repo not found - VibeCard" };
  const owner = loaded.kind === "card" ? loaded.result.owner : s.owner;
  const repo = loaded.kind === "card" ? loaded.result.repo : s.repo;
  const name = `${owner}/${repo}`;
  const title = `${name} - VibeCard`;
  const r = loaded.kind === "card" ? loaded.result : null;
  const description = r
    ? `${name} scores ${r.overall}/100 across 20 genres. ${r.archetype}, ${r.origin?.label ?? "origin unknown"}. ${r.verdict}`
    : `Scores for ${name} across 20 genres, with evidence, an origin estimate and concrete improvements.`;
  const image = cardImageUrl(owner, repo, loaded.kind === "card" ? loaded.version : null);
  const alt = r ? cardAltText(r) : `VibeCard for ${name}: overall score, a six pillar radar, 20 genre scores, archetype and origin estimate.`;
  const url = new URL(`/card/${owner}/${repo}`, siteUrl()).toString();
  return {
    metadataBase: siteUrl(),
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      type: "website",
      siteName: "VibeCard",
      images: [{ url: image, width: 1200, height: 1200, alt, type: "image/png" }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [{ url: image, alt, width: 1200, height: 1200 }],
    },
  };
}

export default async function CardPage({ params }: { params: Promise<Params> }) {
  const s = slug(await params);
  if (s === null) notFound();
  const loaded = await load(s);
  if (loaded.kind === "missing") notFound();
  const owner = loaded.kind === "card" ? loaded.result.owner : s.owner;
  const repo = loaded.kind === "card" ? loaded.result.repo : s.repo;
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col px-5 pt-6 pb-20 sm:pt-10">
      {loaded.kind === "card" ? (
        <JsonLd
          data={[
            repoAnalysisLd(loaded.result, new URL(permalinkPath(owner, repo), siteUrl()).toString()),
            breadcrumbLd([["VibeCard", "/"], [`${owner}/${repo}`, permalinkPath(owner, repo)]]),
          ]}
        />
      ) : null}
      <h1 className="sr-only">
        VibeCard for {owner}/{repo}
      </h1>
      <VibeCardPreview
        owner={owner}
        repo={repo}
        result={loaded.kind === "card" ? loaded.result : null}
        imageSrc={cardImagePath(owner, repo, loaded.kind === "card" ? loaded.version : null)}
        error={loaded.kind === "error" ? loaded.message : null}
      />
      <div className="mt-12 flex flex-wrap justify-center gap-6 text-sm text-zinc-400">
        <Link href={analysisPath(owner, repo)} prefetch={false} className="underline underline-offset-4 hover:text-zinc-200">
          Full analysis of {owner}/{repo}
        </Link>
        <Link href="/" className="underline underline-offset-4 hover:text-zinc-200">
          Score another repo
        </Link>
      </div>
    </main>
  );
}
