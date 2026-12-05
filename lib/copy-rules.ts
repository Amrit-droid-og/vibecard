/**
 * Copy sanitizer for text the product did not write (model replies). Internal: it lists
 * the restricted and banned terms in order to filter them, so it sits outside the paths the
 * copy gate scans. Output follows CLAUDE.md: printable ASCII, no exclamation marks, no em
 * or en dashes, no restricted model terms, no banned marketing words, sentence case.
 */

const RESTRICTED = /(\bA\.I\.|\b(LLM|GPT|Claude|Copilot|agent|vibe coding|machine learning|neural)\b)/i;
const BANNED =
  /\b(elevate|unleash|seamless(ly)?|empower|revolutionize|game-changer|supercharge|effortless|cutting-edge|robust|leverage|harness|delve|embark|journey|landscape|realm|tapestry|testament|amazing|powerful|beautiful)\b|dive into|unlock the power|take it to the next level|say goodbye to|look no further|in today's fast-paced/i;

/**
 * Cleans one line of outside text. Returns null when the text is empty or uses a restricted
 * or banned term; callers then fall back to their own wording. Cuts at a word boundary so
 * the result is at most max characters.
 */
export function sanitizeCopy(text: unknown, max: number): string | null {
  if (typeof text !== "string") return null;
  let s = text
    .replace(/\s*[–—]\s*/g, ", ")
    .replace(/!+/g, ".")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^\x20-\x7e]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.,;:\s]+$/, "");
  if (s.length === 0 || RESTRICTED.test(s) || BANNED.test(s)) return null;
  if (s.length > max) {
    const cut = s.slice(0, max + 1);
    s = cut.slice(0, Math.max(1, cut.lastIndexOf(" "))).replace(/[.,;:\s]+$/, "");
  }
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** True when a string already meets the rules sanitizeCopy enforces. */
export function isCleanCopy(s: string): boolean {
  return /^[\x20-\x7e]*$/.test(s) && s.includes("!") === false && RESTRICTED.test(s) === false && BANNED.test(s) === false;
}
