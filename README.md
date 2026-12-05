<table>
  <tr>
    <td><img src="samples/expressjs-express.png" width="400" alt="VibeCard for expressjs/express: overall score 73, archetype The test bunker. Testing leads, security hygiene lags."></td>
    <td><img src="samples/react-react.png" width="400" alt="VibeCard for react/react: overall score 74, archetype The cult classic. Originality leads, dependency freshness lags."></td>
  </tr>
  <tr>
    <td><img src="samples/pallets-flask.png" width="400" alt="VibeCard for pallets/flask: overall score 74, archetype The test bunker. Testing leads, commit activity lags."></td>
    <td><img src="samples/burntsushi-ripgrep.png" width="400" alt="VibeCard for BurntSushi/ripgrep: overall score 72, archetype The odd inventor. Originality leads, security hygiene lags."></td>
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
