import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { siteUrl } from "@/lib/site";
import "./globals.css";

const description = "Paste a public GitHub repo URL and get a 1200x1200 card scoring it across 20 genres, with evidence, an origin estimate and concrete improvements.";

export const metadata: Metadata = {
  metadataBase: siteUrl(),
  title: { default: "VibeCard", template: "%s" },
  description,
  openGraph: { title: "VibeCard", description, type: "website", siteName: "VibeCard", images: [{ url: "/og.png", width: 1200, height: 1200 }] },
  twitter: { card: "summary_large_image", title: "VibeCard", description, images: ["/og.png"] },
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
          Public GitHub and deps.dev data. Nothing is stored on the server, including BYOK keys. Standard scores are fixed for each UTC day. All scores are heuristic estimates.
        </footer>
      </body>
    </html>
  );
}
