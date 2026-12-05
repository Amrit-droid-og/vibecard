import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { siteUrl } from "@/lib/site";
import "./globals.css";

const description = "Paste a public GitHub repo URL and get a 1200x1200 card scoring it across 12 genres.";

export const metadata: Metadata = {
  metadataBase: siteUrl(),
  title: "VibeCard",
  description,
  openGraph: { title: "VibeCard", description, type: "website", siteName: "VibeCard" },
  twitter: { card: "summary", title: "VibeCard", description },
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
        <footer className="mx-auto w-full max-w-6xl px-5 py-8 text-xs text-zinc-600">
          Public GitHub and deps.dev data. Nothing is stored. Scores are fixed for each UTC day.
        </footer>
      </body>
    </html>
  );
}
