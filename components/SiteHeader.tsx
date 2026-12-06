import Link from "next/link";

/** Wordmark and the secondary pages. Server component, no client code. */
export function SiteHeader() {
  return (
    <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-5">
      <Link href="/" className="flex items-center gap-2 text-sm font-semibold tracking-tight text-zinc-100">
        <svg viewBox="0 0 24 24" width={20} height={20} aria-hidden="true">
          <polygon points="12,2 21,8 19,19 5,19 3,8" fill="#7c3aed" fillOpacity={0.35} stroke="#a78bfa" strokeWidth={1.5} strokeLinejoin="round" />
          <polygon points="12,7 16,10 15,15 9,15 8,10" fill="#c4b5fd" />
        </svg>
        VibeCard
      </Link>
      <nav className="flex items-center gap-5 text-sm text-zinc-400">
        <Link href="/explore" prefetch={false} className="hover:text-zinc-100">
          Explore
        </Link>
        <Link href="/compare" prefetch={false} className="hover:text-zinc-100">
          Compare
        </Link>
        <Link href="/methodology" prefetch={false} className="hidden hover:text-zinc-100 sm:inline">
          Methodology
        </Link>
      </nav>
    </header>
  );
}
