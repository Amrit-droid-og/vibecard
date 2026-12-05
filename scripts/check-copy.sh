#!/usr/bin/env bash
set -e
TARGETS="app components lib README.md package.json"
FAIL=0
# GNU grep does not support the inline (?i) flag in -E mode; case-insensitive checks use -i.

# Files whose strings reach a user: pages, meta tag definitions (app/layout.tsx and
# app/card/[owner]/[repo]/page.tsx live under app/), components, card copy, error copy.
# lib/scoring holds the per-genre evidence lines; lib/badge.ts draws the README badge and
# lib/share.ts builds the README snippet visitors copy.
UI="app components lib/render.tsx lib/site.ts lib/errors.ts lib/archetype.ts lib/scoring lib/badge.ts lib/share.ts README.md"

if grep -rInP '[\x{1F000}-\x{1FAFF}\x{2600}-\x{27BF}\x{2B00}-\x{2BFF}\x{FE0F}]' $TARGETS; then
  echo "FAIL: emoji found"; FAIL=1
fi

if grep -rIniE '\b(elevate|unleash|seamless(ly)?|empower|revolutionize|game-changer|supercharge|effortless|cutting-edge|robust|leverage|harness|delve|embark|journey|landscape|realm|tapestry|testament|amazing|powerful|beautiful)\b' $TARGETS; then
  echo "FAIL: banned marketing word"; FAIL=1
fi

if grep -rIniE "(dive into|unlock the power|take it to the next level|say goodbye to|look no further|in today's fast-paced)" $TARGETS; then
  echo "FAIL: banned marketing phrase"; FAIL=1
fi

if grep -rIniE '\b(AI|A\.I\.|LLM|GPT|Claude|Copilot|agent|prompt|vibe coding|machine learning|neural)\b' $UI; then
  echo "FAIL: forbidden reference in user-visible surface"; FAIL=1
fi

if grep -iE '"description"' package.json | grep -iE '\b(AI|A\.I\.|LLM|GPT|Claude|Copilot|agent|prompt|vibe coding|machine learning|neural)\b'; then
  echo "FAIL: forbidden reference in package.json description"; FAIL=1
fi

if grep -rIn '!' $UI | grep -v '!=' | grep -v '!=='; then
  echo "FAIL: exclamation mark in UI surface"; FAIL=1
fi

# Em dash (U+2014) and en dash (U+2013). Root markdown files are included; CLAUDE.md and
# AGENTS.md (tooling instructions, AGENTS.md is written by next dev) are filtered out by
# explicit path.
if grep -rInP '[\x{2013}\x{2014}]' $UI package.json ./*.md | grep -vE '^(\./)?(CLAUDE|AGENTS)\.md:'; then
  echo "FAIL: em or en dash in user-visible surface"; FAIL=1
fi

# News surfaces: no route, component or root file named like a feed, blog or changelog,
# and no such section in UI copy.
NEWS_HITS="$( { find app components -iregex '.*\(news\|blog\|changelog\|release-notes\|releasenotes\|whats-new\|whatsnew\|announcement\|updates\).*' 2>/dev/null; find . -maxdepth 1 -iregex '\./\(changelog\|news\|releases\|history\|whats-new\)\(\.[a-z]*\)?' 2>/dev/null; } || true)"
if [ -n "$NEWS_HITS" ]; then
  echo "$NEWS_HITS"
  echo "FAIL: news surface found"; FAIL=1
fi
if grep -rIniE "(what's new|whats new|changelog|release notes|announcement|latest news|newsletter)" $UI; then
  echo "FAIL: news surface found"; FAIL=1
fi

if [ "$FAIL" -eq 0 ]; then
  echo "check:copy passed"
fi

exit $FAIL
