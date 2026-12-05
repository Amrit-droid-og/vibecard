/**
 * The copy-ready improvement prompt: a structured brief a maintainer can paste into their
 * coding assistant. Built from the ranked tips and the weakest genres' evidence. Pure and
 * browser-safe. Every line follows the copy rules, since visitors see and copy it.
 */

import { GENRE_INFO } from "./genres";
import type { ScoreResult } from "./types";

/** How many weak genres the prompt lists as context beyond the tips. */
const WEAK_CONTEXT = 6;

export function improvementPrompt(r: ScoreResult): string {
  const depth = r.depth === "deep" ? "deep pass, 32 genres" : "standard pass, 20 genres";
  const weakest = r.genres
    .filter((g) => g.id !== "chaos-factor" && r.notScored.includes(g.id) === false)
    .sort((a, b) => a.score - b.score)
    .slice(0, WEAK_CONTEXT);
  const lines: string[] = [];
  lines.push(`You are working in the GitHub repository ${r.fullName}.`);
  lines.push(
    `A VibeCard audit (${depth}) scored it ${r.overall} out of 100. The scores are heuristic estimates from public repository data, so check each finding against the code before acting on it.`,
  );
  lines.push("");
  lines.push("Goal: make the changes below to raise the weakest scores without changing runtime behavior unless a task says so.");
  lines.push("");
  lines.push("Tasks, highest estimated impact first:");
  if (r.tips.length === 0) lines.push("1. No genre scored below 80. Review the weakest genres listed below and pick one concrete improvement.");
  r.tips.forEach((t, i) => {
    lines.push(`${i + 1}. ${t.label} (score ${t.score}, estimated gain ${t.gain} points): ${t.action}`);
  });
  lines.push("");
  lines.push("What the audit observed in the weakest genres:");
  for (const g of weakest) lines.push(`- ${g.label} ${g.score}: ${g.evidence}. Measures: ${GENRE_INFO[g.id].reads}`);
  lines.push("");
  lines.push("Constraints:");
  lines.push("- Follow the existing code style, tooling and directory layout.");
  lines.push("- Add a dependency only when a task cannot be done without one, and say why.");
  lines.push("- Keep each task in its own commit with a plain imperative message.");
  lines.push("- If a task does not apply to this repository, skip it and explain why.");
  lines.push("");
  lines.push("When you finish, list the files you changed and the tasks you skipped.");
  return lines.join("\n");
}
