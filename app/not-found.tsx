import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Page not found - VibeCard", robots: { index: false } };

export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-col items-start gap-4 px-5 py-24">
      <h1 className="text-2xl font-semibold text-white">Page not found</h1>
      <p className="text-zinc-300">There is no page at this address.</p>
      <Link href="/" className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium text-white hover:bg-violet-500">
        Score a repository
      </Link>
    </main>
  );
}
