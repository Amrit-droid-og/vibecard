/**
 * Builds the static brand images with the card renderer's own pipeline (Satori through
 * @vercel/og, Noto Sans from /assets):
 *   assets/social-preview.png  1280x640  GitHub social preview
 *   public/og.png              1200x630  site OG and Twitter image
 *   public/favicon-32.png      32x32     PNG favicon
 *   app/apple-icon.png         180x180   touch icon
 * The card shown is samples/pallets-flask.png, a real card rendered by lib/render.tsx.
 * Run with: npx tsx scripts/make-brand-images.tsx
 */

import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { ImageResponse } from "@vercel/og";
import type { ReactElement } from "react";
import { FONT_NAME, loadCardFonts } from "../lib/render";

const ROOT = process.cwd();
const BG = "#0a0a0f";
const INK = "#f4f4f5";
const INK_2 = "#a1a1aa";

const iconSvg = readFileSync(path.join(ROOT, "app/icon.svg"), "utf8");
const iconUri = `data:image/svg+xml;base64,${Buffer.from(iconSvg).toString("base64")}`;
const cardUri = `data:image/png;base64,${readFileSync(path.join(ROOT, "samples/pallets-flask.png")).toString("base64")}`;

async function png(el: ReactElement, width: number, height: number): Promise<Buffer> {
  const { regular, bold } = await loadCardFonts();
  const res = new ImageResponse(el, {
    width,
    height,
    fonts: [
      { name: FONT_NAME, data: regular, weight: 400, style: "normal" },
      { name: FONT_NAME, data: bold, weight: 700, style: "normal" },
    ],
  });
  return Buffer.from(await res.arrayBuffer());
}

function Wordmark({ size }: { size: number }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: size * 0.4 }}>
      <img src={iconUri} width={size * 1.3} height={size * 1.3} alt="" />
      <div style={{ display: "flex", fontSize: size, fontWeight: 700, color: INK, letterSpacing: -1 }}>VibeCard</div>
    </div>
  );
}

/** Wordmark and one line on the left, the sample card on the right. */
function Banner({ width, height }: { width: number; height: number }) {
  const card = height - 80;
  return (
    <div style={{ display: "flex", width, height, background: BG, fontFamily: FONT_NAME, alignItems: "center", padding: "0 64px", justifyContent: "space-between" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 28, width: width - card - 64 * 2 - 48 }}>
        <Wordmark size={64} />
        <div style={{ display: "flex", fontSize: 34, color: INK, lineHeight: 1.3, fontWeight: 700 }}>
          Score any public GitHub repository across 20 genres.
        </div>
        <div style={{ display: "flex", fontSize: 24, color: INK_2, lineHeight: 1.4 }}>
          Paste a repo URL and get a shareable card with evidence for every score.
        </div>
        <div style={{ display: "flex", fontSize: 20, color: INK_2 }}>Example card: pallets/flask</div>
      </div>
      <div style={{ display: "flex", borderRadius: 18, overflow: "hidden", border: "2px solid #27272a" }}>
        <img src={cardUri} width={card} height={card} alt="" />
      </div>
    </div>
  );
}

function Icon({ size }: { size: number }) {
  return (
    <div style={{ display: "flex", width: size, height: size }}>
      <img src={iconUri} width={size} height={size} alt="" />
    </div>
  );
}

(async () => {
  const out: [string, Buffer][] = [
    ["assets/social-preview.png", await png(<Banner width={1280} height={640} />, 1280, 640)],
    ["public/og.png", await png(<Banner width={1200} height={630} />, 1200, 630)],
    ["public/favicon-32.png", await png(<Icon size={32} />, 32, 32)],
    ["app/apple-icon.png", await png(<Icon size={180} />, 180, 180)],
  ];
  for (const [file, buf] of out) {
    writeFileSync(path.join(ROOT, file), buf);
    console.log(`${file} ${buf.length} bytes`);
  }
})();
