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

<img src="docs/images/demo.gif" width="800" alt="Demo loop: the URL for pallets/flask is typed into VibeCard, the card assembles with an overall score of 78, then the archetype The test bunker and its verdict appear.">

VibeCard scores a public GitHub repository across 20 genres in six pillars and returns a 1200x1200 PNG card.
Every score comes with a line of evidence from the repository's public data, plus an estimate of whether it looks vibe-coded or made by people.
Each card has a permalink whose link preview is the card, a README badge, a side by side comparison and an analysis page with charts.
There is no login and no database, and a card stays the same for the whole UTC day.

## Install

Requires Node.js 20.9 or later and a fine-grained GitHub token with public repository read access.

```bash
npm ci
cp .env.example .env.local   # set GITHUB_TOKEN
npm run dev
```

Open http://localhost:3000 and paste a repository URL. Before opening a pull request, run `npm run check:copy`, `npm run test` and `npm run build`.

## Docs

- [Getting started](docs/getting-started.md)
- [How scoring works](docs/how-scoring-works.md)
- [API](docs/api.md)
- [Deployment](docs/deployment.md)
- [Self-hosting](docs/self-hosting.md)
- [FAQ](docs/faq.md)
- [Launch checklist](docs/launch-checklist.md)
- [Contributing](CONTRIBUTING.md) and [security policy](SECURITY.md)

MIT licensed. See [LICENSE](LICENSE).
