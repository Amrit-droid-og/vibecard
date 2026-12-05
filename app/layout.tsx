import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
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
      <body>{children}</body>
    </html>
  );
}
