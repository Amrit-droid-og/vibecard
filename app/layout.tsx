import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { DOCS_URL, LICENSE_URL, REPO_URL } from "@/content/landing";
import { siteUrl } from "@/lib/site";
import "./globals.css";

const description = "Paste a public GitHub repository URL and get a shareable card that scores it across 20 genres, with the evidence behind every score.";
const ogAlt = "VibeCard wordmark beside an example card for pallets/flask with an overall score and 20 genre scores.";

export const metadata: Metadata = {
  metadataBase: siteUrl(),
  title: { default: "VibeCard", template: "%s" },
  description,
  openGraph: { title: "VibeCard", description, type: "website", siteName: "VibeCard", images: [{ url: "/og.png", width: 1200, height: 630, alt: ogAlt }] },
  twitter: { card: "summary_large_image", title: "VibeCard", description, images: [{ url: "/og.png", alt: ogAlt }] },
};

export const viewport: Viewport = {
  themeColor: "#0a0a0f",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col">
        <SiteHeader />
        <div className="flex-1">{children}</div>
        <footer className="mx-auto flex w-full max-w-6xl flex-col gap-4 border-t border-white/10 px-5 py-8 text-sm text-zinc-400 sm:flex-row sm:items-start sm:justify-between">
          <p className="max-w-xl">
            Public GitHub and deps.dev data. Nothing is stored on the server, including BYOK keys. Standard scores are fixed for each UTC day. All scores are heuristic estimates.
          </p>
          <nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-2">
            <a href={DOCS_URL} className="hover:text-zinc-100">Docs</a>
            <Link href="/methodology" prefetch={false} className="hover:text-zinc-100">Methodology</Link>
            <a href={REPO_URL} className="hover:text-zinc-100">GitHub</a>
            <a href={LICENSE_URL} className="hover:text-zinc-100">MIT license</a>
          </nav>
        </footer>
      </body>
    </html>
  );
}
