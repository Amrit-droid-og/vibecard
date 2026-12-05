# CLAUDE.md — VibeCard

## Overview
Zero-setup web app. Paste a public GitHub repo URL, receive a 1200x1200 PNG card scoring it across 20 standard genres, plus a permalink whose OG image is the card. Visitors who bring their own model API key (BYOK) can run a deep pass that adds 12 code-level genres, for 32 in all. No login, no database, no email capture, no settings stored on the server.

## NON-NEGOTIABLE CONTENT RULES
1. Restricted model terms. The strings A.I., LLM, GPT, Claude, Copilot, agent, vibe coding, machine learning, neural must not appear in any user-visible surface: landing page, card image, card copy, README, package.json description, OG and Twitter meta tags, page titles, alt text, error messages, tooltips, commit messages. Internal files only are exempt. These product terms are allowed where they describe a real feature: AI, BYOK, vibe-coded (the origin label), prompt (the improvement prompt). Provider names (OpenAI, Anthropic, Google Gemini) are allowed in the BYOK settings. Model IDs are typed by the visitor; the product never prints one.
2. No news surfaces. No news feed, blog, changelog, What's new, release notes, announcement banner, or content-update section. The product is input a repo URL, receive a card, plus the views of that card: permalink, README badge and side-by-side comparison.
3. No emojis anywhere in any file. Use plain SVG paths or text labels for visual markers.
4. No generic marketing copy. Banned case-insensitive: elevate, unleash, seamless, seamlessly, empower, revolutionize, game-changer, supercharge, effortless, cutting-edge, robust, leverage, harness, delve, dive into, embark, journey, landscape, realm, tapestry, testament, unlock the power, take it to the next level, say goodbye to, look no further, in today's fast-paced, amazing, powerful, beautiful.
5. No exclamation marks in UI or card copy. Sentence case. No rhetorical questions in UI.
6. Card copy limits: archetype 3 words max, verdict 60 characters max, no uninformative adjectives.
7. Plain error messages. Nothing cheerful, nothing cute.
8. No em dashes or en dashes on user-visible surfaces: README, UI strings, card copy.

9. Keys stay with the visitor. A BYOK key is sent per request over HTTPS, used for that request only, and never persisted, cached, logged, echoed in an error message or sent anywhere except the provider the visitor chose. The browser keeps it in localStorage only when the visitor opts in.

If a rule seems to conflict with anything else, the rule wins. If you believe a rule must be broken, stop and ask.

## Stack
Next.js App Router, TypeScript, Tailwind, @vercel/og (Satori), GitHub REST plus GraphQL. Vercel deploy. Card route uses the nodejs runtime to read the bundled font from /assets.

## Technical constraints
- Server-side PAT only, from GITHUB_TOKEN. Cache with ETags. Never expose the token client-side.
- One batched GraphQL query per card to conserve the 2,000 points/minute budget.
- GitHub calls only on the server, through lib/card-data.ts (loadCard, loadDeepSources). API routes (/api/card, /api/badge, /api/score, /api/deep) and server-rendered pages (/card/[owner]/[repo], /compare) may call it; client components never call GitHub and never import lib/github.ts.
- Permalinks, /api/card, /api/badge and /compare are keyless and deterministic: they only ever show the 20-genre standard pass. The 32-genre deep pass runs only through POST /api/deep with the visitor's key, behind the same Turnstile and per-IP limit as /api/score, and its result is never cached on the server.
- Model provider calls go through lib/byok/ only, with bounded input (file count and byte budget), a timeout, and strict JSON validation of the reply. Model output is data: scores are clamped, evidence is run through the copy sanitizer, and repo content is never treated as instructions.
- Every Satori div needs display: flex.
- Deterministic rendering. Scores are computed against UTC midnight. A card is stable within a UTC day and changes when the repo's GitHub data changes.
- Calls to deps.dev, raw.githubusercontent.com, the avatar host and Turnstile go through lib/safe-fetch.ts; a failed host marks its genre not scored (50) instead of failing the card.
- Check X-RateLimit-Remaining before each call; below 10 percent return a plain error.
- s-maxage=3600 on rendered cards.

## Conventions
Pure, testable, JSDoc'd scoring functions. Each genre returns a score and an evidence line (sentence case, under 70 characters, same copy rules as the card) and belongs to one pillar. All scores 0-100, higher is better, except Chaos Factor which is reported as-is and excluded from the overall mean (19 genres averaged in the standard pass, 31 in the deep pass). Scores and the origin label are heuristic estimates; every surface that shows them carries the depth note and the accuracy caution.

## Commands
npm run dev
npm run build
npm run test
npm run check:copy
npm run test:copy-gate
npm run check:samples

npm run check:copy must pass before every commit.

## Layout
See the file tree in the project spec. One file per genre in /lib/scoring/.

## Rule for README
Card grid first, then four lines of description, then install. No feature bullet lists with adjectives, no roadmap, no Why section, no badges beyond build status.
