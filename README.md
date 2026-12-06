<table>
  <tr>
    <td><img src="samples/expressjs-express.png" width="400" alt="VibeCard for expressjs/express: overall score 75 across 20 genres, archetype The test bunker, Made by people. Testing leads, onboarding lags."></td>
    <td><img src="samples/react-react.png" width="400" alt="VibeCard for react/react: overall score 79 across 20 genres, archetype The odd inventor, Made by people. Originality leads, dependency freshness lags."></td>
  </tr>
  <tr>
    <td><img src="samples/pallets-flask.png" width="400" alt="VibeCard for pallets/flask: overall score 78 across 20 genres, archetype The test bunker, Made by people. Testing leads, commit activity lags."></td>
    <td><img src="samples/burntsushi-ripgrep.png" width="400" alt="VibeCard for BurntSushi/ripgrep: overall score 76 across 20 genres, archetype The odd inventor, Made by people. Originality leads, issue response lags."></td>
  </tr>
</table>

VibeCard scores a public GitHub repo across 20 genres in six pillars and returns a 1200x1200 PNG card with an origin label, Vibe-coded or Made by people.
Each score comes with an evidence line, every repo gets an analysis page at /card/owner/repo/analysis with charts of its activity, contributors, releases and dependencies, and the report ranks the fixes most likely to raise the score.
Visitors can add their own AI key (BYOK) for a deep pass that reads sampled source code and adds 12 code-level genres, for 32 in all; the key is never stored on the server.
Permalinks at /card/owner/repo, badges and comparisons are keyless and show the standard pass, which is stable within a UTC day; there is no login and no database.

## Install

Requires Node.js 20.9 or later and a GitHub personal access token with read access to public repositories.

```bash
npm install
cp .env.example .env.local
# set GITHUB_TOKEN in .env.local
npm run dev
```

| Variable | Required | Purpose |
| --- | --- | --- |
| `GITHUB_TOKEN` | yes | Server-side token for the GitHub REST and GraphQL APIs. Never sent to the browser. |
| `SITE_URL` | no | Absolute base URL for permalinks and OG tags. Defaults to the Vercel deployment URL. |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | in production | Cloudflare Turnstile site key. Optional in local development, where the check runs only when both keys are set. |
| `TURNSTILE_SECRET_KEY` | in production | Cloudflare Turnstile secret, read on the server only. |

Production requires both Turnstile keys. On Vercel, or under `next start`, the scoring endpoint answers 500 "Server misconfigured" until both are set. Card images and permalinks never need a token.

```bash
npm run test        # scoring, rendering, BYOK and page tests
npm run check:copy  # copy rules, also run by the pre-commit hook
npm run test:copy-gate  # proves the copy check catches one planted violation per rule
npm run check:samples   # README sample cards match the renderer, and the live cards when GITHUB_TOKEN is set
npm run build
```

To deploy on Vercel, import the repo and set `GITHUB_TOKEN` and both Turnstile keys in the project settings.

## Badge and compare

`GET /api/badge?repo=owner/repo` returns an SVG badge with the overall score out of 100 and the archetype; add `&type=origin` for a badge that shows the origin label instead. The score is red below 40, amber from 40 to 70 and green above 70. A bad repo parameter answers 400 and a missing repo answers 404 "Repo not found.", both as plain text. Badges are cached for an hour at the edge, or for a year when `&v=` matches the card hash. To show one in a README, paste this HTML, which GitHub renders in Markdown:

```html
<a href="https://your-host/card/owner/repo"><img src="https://your-host/api/badge?repo=owner/repo" alt="VibeCard score for owner/repo"></a>
```

`/compare?a=owner/repo&b=owner/repo` shows two repos side by side: overall scores, archetypes, origin labels, an overlaid six pillar radar, the widest gaps, each side's top improvements, and the difference and evidence for every one of the 20 standard genres. Both cards are computed on the server.

## Analysis page

`/card/owner/repo/analysis` charts what the standard pass read, from the same cached data as the card, with no extra GitHub calls: key numbers, the six pillars, every origin signal and its points, all 20 genres with evidence, commits per day, lines added and deleted per commit, who wrote the recent commits, languages, the release timeline, files by folder and type, dependencies against the deps.dev index, and which repository health files exist. Every chart has a table view. `/methodology` explains each genre and signal, and `/explore` links to cards for popular repos.

## Genres

The standard pass runs for everyone without a key and reads public GitHub and deps.dev data. Its 20 genres are heat, pattern originality, security posture, doc gospel, test signal, community pulse, abandonment risk (100 means low risk), code aesthetics, tooling currency, hype cycle, maintainability, dependency hygiene, release discipline, CI rigor, issue responsiveness, contributor diversity, API stability, onboarding clarity, license clarity and chaos factor. The overall score is the mean of the first 19; chaos factor is reported as-is.

The deep pass adds 12 genres read from sampled source files: architecture coherence, abstraction discipline, error handling depth, edge case coverage, naming precision, state predictability, performance awareness, security boundary rigor, test meaningfulness, domain modeling, dead code restraint and refactor readiness. Its overall is the mean of 31 genres. The card radar groups every genre into six pillars: activity, community, quality, security, docs and design.

## Deep pass with your own key

Open "Deep pass with your own AI key" under any report, choose OpenAI, Anthropic, Google Gemini or an OpenAI-compatible endpoint, type the model ID as your provider names it, and paste your API key. The browser posts it to `POST /api/deep` over HTTPS with the repo; the server reads up to 24 source files (160 KB) from the repo's default branch, sends one request to the provider you chose, validates the JSON reply, clamps every score to 0 to 100 and filters the text through the same copy rules as the card. The key is used for that request only: it is not stored, cached, logged or included in any error message. The browser keeps it in localStorage only when you tick "Remember these settings". A custom endpoint must be a public HTTPS URL. The route sits behind Turnstile and a limit of 5 runs per IP per hour, and its result is never cached or given a permalink. If the provider rejects the key, rate limits or times out, the page says so plainly and keeps the standard result.

## Origin label, tips and notes

The origin label is a heuristic estimate. The standard pass reads co-author and tool trailers on recent commits, assistant config and leftover planning files, bulleted and long commit bodies, large commit bursts, added lines per active day, low churn, a young and large codebase from one or two authors, the layout of the README, pictographs and narrating comments in sampled source, informal commit subjects, pull request review depth, the number of authors and whether the repo started before 2022. Bots, merges and dependency bumps are left out, and in repos older than 2022 the workflow signals count half. The analysis page shows every signal and its points. `scripts/origin-eval.ts` checks the classifier against labelled public repos: 24 of 25 correct in the last run. The deep pass refines it with the model's reading of code patterns.

Each report ranks up to five genres below 80 by estimated gain to the overall score, with one concrete action each, and builds an improvement prompt from them for a coding assistant. The JSON and Markdown exports carry every genre, its evidence, the tips and both notes.

Every surface that shows scores carries two notes. Analysis depth: ratings depend on how deep the analysis goes, and the 32-genre deep pass can move scores up or down from the 20-genre standard pass. Accuracy: scores and the origin label are heuristic estimates derived from observable repository data, may be inaccurate, and are not a judgment of the people behind the project.

## Security

Pages send a Content Security Policy, frame protection, HSTS and a strict referrer policy. `POST /api/deep` refuses cross-site requests and bodies over 16 KB. Keyless routes and pages limit each IP to 40 uncached repos per 10 minutes, so nobody can drain the GitHub token; cached cards are unlimited, and GitHub's image proxy is exempt so README badges keep working. A custom AI endpoint is resolved once, every address must be public, and the request connects to the checked address only, so a hostname cannot switch to an internal address between the check and the call. Report vulnerabilities through private vulnerability reporting, as described in `.github/SECURITY.md`.
