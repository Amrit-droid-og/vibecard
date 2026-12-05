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
