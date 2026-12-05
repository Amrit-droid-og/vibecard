import { isValidElement, type ReactElement, type ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { CARD_SIZE, FOOTER_TEXT, VibeCard, loadCardFonts, renderCardPng, scoreColor } from "@/lib/render";
import { scoreRepo } from "@/lib/scoring";
import type { CardInput } from "@/lib/types";
import { NOW, normalFixture, solidPngDataUri, youngFixture, zeroDataFixture } from "./fixtures";

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function cardFor(make: () => ReturnType<typeof normalFixture>, avatar: string | null): CardInput {
  return { ...scoreRepo(make(), NOW), avatarDataUri: avatar };
}

function pngSize(buf: Buffer): { width: number; height: number } {
  expect(buf.subarray(12, 16).toString("ascii")).toBe("IHDR");
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

/** Expands function components and collects every host element and text node. */
function walk(node: ReactNode, visit: (el: ReactElement<{ style?: Record<string, unknown>; children?: ReactNode }>) => void, texts: string[]): void {
  if (node === null || node === undefined || typeof node === "boolean") return;
  if (typeof node === "string" || typeof node === "number") {
    texts.push(String(node));
    return;
  }
  if (Array.isArray(node)) {
    for (const child of node) walk(child, visit, texts);
    return;
  }
  if (isValidElement(node)) {
    const el = node as ReactElement<{ style?: Record<string, unknown>; children?: ReactNode }>;
    if (typeof el.type === "function") {
      walk((el.type as (p: unknown) => ReactNode)(el.props), visit, texts);
      return;
    }
    visit(el);
    walk(el.props.children, visit, texts);
  }
}

describe("card rendering", () => {
  it("renders byte-identical PNGs for the same input", async () => {
    const font = await loadCardFonts();
    const input = cardFor(normalFixture, solidPngDataUri());
    const a = await renderCardPng(input, font);
    const b = await renderCardPng(input, font);
    expect(a.length).toBeGreaterThan(10_000);
    expect(Buffer.compare(a, b)).toBe(0);
    const c = await renderCardPng(cardFor(normalFixture, solidPngDataUri()));
    expect(Buffer.compare(a, c)).toBe(0);
  });

  it("outputs a valid 1200x1200 PNG for each fixture", async () => {
    for (const [make, avatar] of [[zeroDataFixture, null], [youngFixture, solidPngDataUri()], [normalFixture, null]] as const) {
      const png = await renderCardPng(cardFor(make, avatar));
      expect(png.subarray(0, 8).equals(PNG_SIGNATURE)).toBe(true);
      expect(pngSize(png)).toEqual({ width: CARD_SIZE, height: CARD_SIZE });
      expect(png.subarray(png.length - 8, png.length - 4).toString("ascii")).toBe("IEND");
    }
  });

  it("gives every div display: flex and keeps the copy clean", () => {
    for (const make of [zeroDataFixture, youngFixture, normalFixture]) {
      const texts: string[] = [];
      let divs = 0;
      walk(
        VibeCard({ input: cardFor(make, null) }),
        (el) => {
          if (el.type === "div") {
            divs++;
            expect(el.props.style?.display).toBe("flex");
          }
        },
        texts,
      );
      expect(divs).toBeGreaterThan(20);
      const all = texts.join(" ");
      expect(all).not.toContain("!");
      expect(all).toMatch(/^[\x20-\x7E]*$/);
      expect(texts).toContain(FOOTER_TEXT);
    }
  });

  it("color-codes the overall score", () => {
    expect(scoreColor(39)).toBe("#ef4444");
    expect(scoreColor(40)).toBe("#f59e0b");
    expect(scoreColor(70)).toBe("#f59e0b");
    expect(scoreColor(71)).toBe("#22c55e");
  });
});
