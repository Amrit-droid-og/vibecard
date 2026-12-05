/**
 * Score colors shared by the card, the badge and the web UI: red below 40, amber 40 to 70,
 * green above 70. No imports, so client components can use it.
 */

export const SCORE_RED = "#ef4444";
export const SCORE_AMBER = "#f59e0b";
export const SCORE_GREEN = "#22c55e";

export function scoreColor(score: number): string {
  if (score < 40) return SCORE_RED;
  if (score <= 70) return SCORE_AMBER;
  return SCORE_GREEN;
}

/** Tailwind classes for the origin pill on the web surfaces; the PNG uses matching colors. */
export const ORIGIN_STYLE: Record<string, string> = {
  "Vibe-coded": "border-amber-400/50 bg-amber-400/10 text-amber-200",
  "Made by people": "border-teal-400/50 bg-teal-400/10 text-teal-200",
};
