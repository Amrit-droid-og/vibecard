# API

All routes are read-only and keyless except `/api/deep`. Responses never include the server's GitHub token. Errors use the plain messages listed at the end.

## GET /api/score

Scores a repository and returns the result as JSON.

```
GET /api/score?repo=pallets/flask
x-turnstile-token: <token from the Turnstile widget>
```

`repo` accepts `owner/repo` or a full GitHub URL. When Turnstile is configured the token is required, in the `x-turnstile-token` header or in a POST body.

## POST /api/score

```
POST /api/score
Content-Type: application/json

{ "repo": "https://github.com/pallets/flask", "turnstileToken": "<token>" }
```

### Success, status 200

```json
{
  "ok": true,
  "v": "1a2b3c4d5e6f",
  "result": {
    "owner": "pallets",
    "repo": "flask",
    "fullName": "pallets/flask",
    "overall": 78,
    "archetype": "The test bunker",
    "verdict": "Testing leads, commit activity lags.",
    "depth": "standard",
    "asOf": "2026-12-06T00:00:00.000Z",
    "chaos": 8,
    "genres": [
      {
        "id": "heat",
        "label": "Heat",
        "short": "Heat",
        "pillar": "activity",
        "pass": "standard",
        "score": 32,
        "evidence": "Last push 35 days ago, 0 commits in 30 days, PRs merge in 27 days"
      }
    ],
    "origin": { "label": "Made by people", "confidence": 0, "reason": "...", "signals": [] },
    "facts": { "stars": 75000, "forks": 17000, "commits30": 0, "openIssues": 1, "releases": 38 },
    "tips": [],
    "degraded": [],
    "notScored": [],
    "unavailable": false
  }
}
```

The `genres` array holds all 20 standard genres; one is shown above. `v` is the card hash, or null when the repository could not be read.

### Failure

```json
{ "ok": false, "error": "Repo not found." }
```

Some failures before scoring, such as the IP limit, Turnstile and the production guard, answer with a plain text body instead of JSON.

## GET /api/card

Returns the card as a 1200x1200 PNG.

```
GET /api/card?repo=pallets/flask
GET /api/card?owner=pallets&repo=flask
GET /api/card?repo=pallets/flask&v=1a2b3c4d5e6f
```

- Status 200 with `Content-Type: image/png`. No redirects.
- `HEAD` returns the same status and headers with no body, for link preview crawlers.
- Without `v`, or with a `v` that no longer matches, the response is cached at the edge for an hour: `s-maxage=3600`.
- With `v` equal to the current card hash, the response is cached as immutable for a year. A new hash means a new URL, so a cached image is never stale.
- When GitHub cannot be read the route still answers 200 with a card whose genres are all not scored.

## Versioned hash

The hash `v` is 12 hex characters derived from everything the card shows: scores, archetype, verdict, origin and key numbers. It changes when the repository's GitHub data changes in a way the card shows, and stays the same within a UTC day otherwise. Permalinks use it for their OG image URL, so a shared link always shows the card as it was scored.

## GET /api/badge

Returns an SVG badge for a README.

```
GET /api/badge?repo=pallets/flask
GET /api/badge?repo=pallets/flask&type=origin
```

`type` is `score` (the default) or `origin`. Any other value answers 400 with `Badge type must be score or origin.`

## POST /api/deep

Runs the 32-genre deep pass with the visitor's own provider key. The body carries the repository, the provider, the model, the key and a Turnstile token, and must come from the site itself and stay under 16 KB. The key is used for that one request and never stored. Results are not cached.

## Status codes

| Status | When | Message |
| --- | --- | --- |
| 400 | The input is not a GitHub repository | `Enter a public GitHub repo URL, for example github.com/vercel/next.js.` |
| 400 | Turnstile failed | `Verification failed.` |
| 404 | The repository does not exist or is private | `Repo not found.` |
| 429 | The per-IP limit is reached; `Retry-After` is set | `Rate limit reached, try again in 12 minutes.` |
| 429 | Less than 10 percent of the GitHub quota is left | `GitHub rate limit reached, try again in 12 minutes.` |
| 500 | Production without Turnstile keys | `Server misconfigured` |
| 500 | No GitHub token on the server | `The server has no GitHub token configured.` |
| 502 | GitHub failed | `GitHub request failed, try again later.` |
