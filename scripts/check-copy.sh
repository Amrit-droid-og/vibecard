#!/usr/bin/env bash
set -e
FAIL=0
# Only paths that exist are scanned, so a surface can be added before its folder is.
existing() { for p in "$@"; do [ -e "$p" ] && printf '%s ' "$p"; done; return 0; }
# Every recursive scan skips installed packages and render output (remotion/ has its own).
EX="--exclude-dir=node_modules --exclude-dir=out --exclude-dir=.next"

# All public surfaces: product code, docs, landing copy, video caption sources, root
# documents and GitHub metadata (templates, workflows, docs/github-metadata.md).
TARGETS="$(existing app components lib README.md package.json docs content remotion SECURITY.md CONTRIBUTING.md CODE_OF_CONDUCT.md LICENSE .github)"
# GNU grep does not support the inline (?i) flag in -E mode; case-insensitive checks use -i.

# Files whose strings reach a user: pages, meta tag definitions (app/layout.tsx and
# app/card/[owner]/[repo]/page.tsx live under app/), components, card copy, error copy.
# lib/scoring holds the per-genre evidence lines; lib/badge.ts draws the README badge and
# lib/share.ts builds the README snippet visitors copy. lib/genres.ts, lib/byok,
# lib/improvement-prompt.ts and lib/export.ts hold copy shown or copied in the UI.
# lib/copy-rules.ts and lib/origin-markers.ts list restricted terms in order to filter or
# detect them; they are internal and stay out of the scan.
UI="$(existing app components lib/render.tsx lib/site.ts lib/errors.ts lib/archetype.ts lib/scoring lib/badge.ts lib/share.ts lib/genres.ts lib/byok lib/compare.ts lib/improvement-prompt.ts lib/export.ts lib/dashboard.ts lib/seo.ts lib/explore.ts README.md docs content remotion SECURITY.md CONTRIBUTING.md CODE_OF_CONDUCT.md .github)"

if grep $EX -rInP '[\x{1F000}-\x{1FAFF}\x{2600}-\x{27BF}\x{2B00}-\x{2BFF}\x{FE0F}]' $TARGETS; then
  echo "FAIL: emoji found"; FAIL=1
fi

# lib/copy-rules.ts lists the banned words in order to filter model output; it is excluded by name.
if grep $EX -rIniE --exclude=copy-rules.ts '\b(elevate|unleash|seamless(ly)?|empower|revolutionize|game-changer|supercharge|effortless|cutting-edge|robust|leverage|harness|delve|embark|journey|landscape|realm|tapestry|testament|amazing|powerful|beautiful)\b' $TARGETS; then
  echo "FAIL: banned marketing word"; FAIL=1
fi

if grep $EX -rIniE --exclude=copy-rules.ts "(dive into|unlock the power|take it to the next level|say goodbye to|look no further|in today's fast-paced)" $TARGETS; then
  echo "FAIL: banned marketing phrase"; FAIL=1
fi

# AI, BYOK, vibe-coded and prompt are product terms (CLAUDE.md rule 1) and are allowed.
if grep $EX -rIniE '(\bA\.I\.|\b(LLM|GPT|Claude|Copilot|agent|vibe coding|machine learning|neural)\b)' $UI; then
  echo "FAIL: forbidden reference in user-visible surface"; FAIL=1
fi

if grep -iE '"description"' package.json | grep -iE '(\bA\.I\.|\b(LLM|GPT|Claude|Copilot|agent|vibe coding|machine learning|neural)\b)'; then
  echo "FAIL: forbidden reference in package.json description"; FAIL=1
fi

if grep $EX -rIn '!' $UI | grep -v '!=' | grep -v '!==' | grep -vE ':1:#!/'; then
  echo "FAIL: exclamation mark in UI surface"; FAIL=1
fi

# Em dash (U+2014) and en dash (U+2013). Root markdown files are included; CLAUDE.md and
# AGENTS.md (tooling instructions, AGENTS.md is written by next dev) are filtered out by
# explicit path.
if grep $EX -rInP '[\x{2013}\x{2014}]' $UI package.json ./*.md | grep -vE '^(\./)?(CLAUDE|AGENTS)\.md:'; then
  echo "FAIL: em or en dash in user-visible surface"; FAIL=1
fi

# News surfaces: no route, component or root file named like a feed, blog or changelog,
# and no such section in UI copy.
NEWS_HITS="$( { find $(existing app components docs content) -iregex '.*\(news\|blog\|changelog\|release-notes\|releasenotes\|whats-new\|whatsnew\|announcement\|updates\).*' 2>/dev/null; find . -maxdepth 1 -iregex '\./\(changelog\|news\|releases\|history\|whats-new\)\(\.[a-z]*\)?' 2>/dev/null; } || true)"
if [ -n "$NEWS_HITS" ]; then
  echo "$NEWS_HITS"
  echo "FAIL: news surface found"; FAIL=1
fi
# CHANGELOG in capitals is a file name in an analyzed repo (API stability reads it), not a
# section of this product, so that exact token is removed before the check. Any other
# spelling, such as a Changelog heading, still fails.
NEWS_RE="(what's new|whats new|changelog|release notes|announcement|latest news|newsletter)"
if grep $EX -rIniE "$NEWS_RE" $UI | sed 's/CHANGELOG//g' | grep -iE "$NEWS_RE"; then
  echo "FAIL: news surface found"; FAIL=1
fi

if [ "$FAIL" -eq 0 ]; then
  echo "check:copy passed"
fi

exit $FAIL
