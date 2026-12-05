<table>
  <tr>
    <td><img src="samples/expressjs-express.png" width="400" alt="VibeCard for expressjs/express: overall score 77, archetype The test bunker. Testing leads, commit activity lags."></td>
    <td><img src="samples/react-react.png" width="400" alt="VibeCard for react/react: overall score 75, archetype The cult classic. Originality leads, dependency freshness lags."></td>
  </tr>
  <tr>
    <td><img src="samples/pallets-flask.png" width="400" alt="VibeCard for pallets/flask: overall score 78, archetype The test bunker. Testing leads, commit activity lags."></td>
    <td><img src="samples/burntsushi-ripgrep.png" width="400" alt="VibeCard for BurntSushi/ripgrep: overall score 74, archetype The odd inventor. Originality leads, code style lags."></td>
  </tr>
</table>

VibeCard scores a public GitHub repo across 12 genres and returns a 1200x1200 PNG card.
Paste a repo URL; the server reads the repo through the GitHub API and computes each score with fixed rules.
Every card has a permalink at /card/owner/repo whose OG image is the card itself; there is no login, no database and no settings.
Scores are computed against UTC midnight. A card is stable within a UTC day and changes when the repo's GitHub data changes.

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
npm run test        # scoring and rendering tests
npm run check:copy  # copy rules, also run by the pre-commit hook
npm run test:copy-gate  # proves the copy check catches one planted violation per rule
npm run check:samples   # README sample cards match the renderer, and the live cards when GITHUB_TOKEN is set
npm run build
```

To deploy on Vercel, import the repo and set `GITHUB_TOKEN` and both Turnstile keys in the project settings.

## Badge and compare

`GET /api/badge?repo=owner/repo` returns an SVG badge with the overall score out of 100 and the archetype. The score is red below 40, amber from 40 to 70 and green above 70. A bad repo parameter answers 400 and a missing repo answers 404 "Repo not found.", both as plain text. Badges are cached for an hour at the edge, or for a year when `&v=` matches the card hash. To show one in a README, paste this HTML, which GitHub renders in Markdown:

```html
<a href="https://your-host/card/owner/repo"><img src="https://your-host/api/badge?repo=owner/repo" alt="VibeCard score for owner/repo"></a>
```

`/compare?a=owner/repo&b=owner/repo` shows two repos side by side: overall scores, archetypes, an overlaid radar, and the difference and evidence for every genre. Both cards are computed on the server.
