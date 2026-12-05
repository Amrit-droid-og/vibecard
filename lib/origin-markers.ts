/**
 * Internal detection patterns for the origin classifier (lib/scoring/origin.ts). These name
 * coding tools so the classifier can find their traces; they never reach a user-visible
 * surface, which is why they live outside lib/scoring (the copy gate scans lib/scoring as
 * user-visible because it holds evidence lines). Evidence lines refer to "AI tool trailers"
 * and "assistant config files", never to a tool by name.
 */

/** Commit trailers and footers that coding assistants add to the commits they write. */
export const TOOL_TRAILER_RE = new RegExp(
  [
    String.raw`co-authored-by:[^\n]*\b(claude|copilot|cursor|devin|aider|codex|gemini|windsurf|codeium|cline|openhands|sweep|jules|amazon q|tabnine|replit|lovable|bolt|v0)\b`,
    String.raw`generated (with|by) \[?(claude|cursor|aider|codex|copilot|gemini|windsurf|devin)`,
    String.raw`\(aider\)`,
    String.raw`\u{1F916}`,
  ].join("|"),
  "iu",
);

/** Files and folders that configure a coding assistant for a repo. */
export const ASSISTANT_CONFIG_RE =
  /^(CLAUDE\.md|AGENTS\.md|GEMINI\.md|\.cursorrules|\.windsurfrules|\.clinerules|\.aider\.conf\.ya?ml|\.github\/copilot-instructions\.md|\.cursor\/|\.claude\/|\.windsurf\/|\.roo\/|\.continue\/|\.kiro\/|\.junie\/|\.aiassistant\/|\.devin\/)/i;

/** Root markdown files of the kind an assistant leaves behind after a session. */
export const PLANNING_DOC_RE =
  /^[\w-]*(IMPLEMENTATION|SUMMARY|PLAN|PROGRESS|TASKS?|STATUS|REPORT|FIX(ES)?|COMPLETE|COMPLETION|DONE|NEXT_STEPS|REFACTOR|MIGRATION_NOTES|ANALYSIS|AUDIT)[\w-]*\.md$/i;
