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

/** Planning and report documents one folder down (docs/, notes/), same naming as above. */
export const NESTED_PLANNING_DOC_RE =
  /^(docs?|notes?|plans?|\.?ai|tasks)\/[\w-]*(IMPLEMENTATION|SUMMARY|PLAN|PROGRESS|STATUS|REPORT|COMPLETE|COMPLETION|NEXT_STEPS|ANALYSIS|AUDIT|PHASE_?\d)[\w-]*\.md$/i;

/** Pictographic characters (the emoji range), matched by property so no file holds one. */
export const PICTOGRAPH_RE = /\p{Extended_Pictographic}/gu;

/** A markdown heading that starts with a pictograph, the house style of generated READMEs. */
export const PICTOGRAPH_HEADING_RE = /^#{1,4}\s*\p{Extended_Pictographic}/gmu;

/** "- **Feature**: text" bullets, another generated README habit. */
export const BOLD_COLON_BULLET_RE = /^\s*[-*]\s+\*\*[^*\n]{2,40}\*\*\s*[:\u2013\u2014-]\s+\S/gm;

/** The em dash, which generated prose uses far more than people typing on a keyboard. */
export const EM_DASH_RE = /\u2014/g;

/**
 * Comment lines that narrate the next line of code, typical of generated source. Matched on
 * comment text only (after //, # or inside a block comment).
 */
export const NARRATING_COMMENT_RE = new RegExp(
  String.raw`^\s*(?://|#|\*)\s*(step \d+[:.]|helper (function|method) (to|for|that)|this (function|method|component|hook|class) (is responsible|handles|will|creates|returns)|initialize (the|a) |create (a|the) new |import (necessary|required) |define (the|a) |main (function|entry point)|todo: implement|example usage|usage example|add error handling|handle (the )?error|check if (the )?)`,
  "gim",
);

/** Commit subjects people type when nobody is watching: short, lowercase, or a quick fix. */
export const INFORMAL_SUBJECT_RE = /^(wip\b|typo|oops|fixup|tmp\b|temp\b|lol|ugh|meh|minor\b|small fix|quick fix|fix typo|more\b|stuff|cleanup$|asdf|test$|update$|\.+$|[a-z][^A-Z\n]{0,18}$)/;

/** Subjects of commits that carry no authorship signal: merges, reverts and dependency bumps. */
export const NEUTRAL_SUBJECT_RE = /^(merge (pull request|branch|remote)|revert "|bump |chore\(deps|build\(deps|update dependency|release v?\d|v?\d+\.\d+\.\d+$)/i;
