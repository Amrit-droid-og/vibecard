/**
 * Every line of text that appears on screen in the video and the README demo loop. The
 * copy gate (scripts/check-copy.sh) scans this folder, so these follow the content rules:
 * sentence case, no exclamation marks, no emoji, no em or en dashes.
 * The archetype and verdict come from the real card (public/generated/card.json).
 */
export const CAPTIONS = {
  paste: "Paste a repo URL.",
  url: "https://github.com/pallets/flask",
  button: "Make card",
  scoring: "Scored across 20 genres from public GitHub data.",
  verdictLead: "Every card names an archetype and a verdict.",
  outro: "Score any public GitHub repository.",
  wordmark: "VibeCard",
  site: "vibecard-ecru.vercel.app",
};
