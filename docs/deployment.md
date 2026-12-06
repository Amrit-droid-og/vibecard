# Deployment

VibeCard is a Next.js app that deploys to Vercel with no database and no other services. The card route uses the Node.js runtime because it reads the bundled fonts from `/assets`.

## Environment variables

| Name | Required | Exposed to the browser | Purpose |
| --- | --- | --- | --- |
| `GITHUB_TOKEN` | Yes | No | Reads public repository data from the GitHub REST and GraphQL APIs |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Yes in production | Yes | Cloudflare Turnstile widget on the scoring form |
| `TURNSTILE_SECRET_KEY` | Yes in production | No | Verifies Turnstile tokens on `/api/score` |
| `SITE_URL` | Recommended | No | Absolute base URL for permalinks, canonical links and OG tags |

Only names that start with `NEXT_PUBLIC_` reach the browser. Without `SITE_URL` the app falls back to the Vercel production URL.

## GitHub token

Use a fine-grained personal access token that can read public repositories and nothing else.

1. On GitHub open Settings, Developer settings, Personal access tokens, Fine-grained tokens, Generate new token.
2. Name it `vibecard-production` and pick an expiration date.
3. Under Repository access choose Public repositories (read-only).
4. Leave every permission at No access. Public read needs none.
5. Generate the token and copy it once.

To rotate it:

1. Generate a new token with the same settings.
2. Run `vercel env rm GITHUB_TOKEN production`, then `vercel env add GITHUB_TOKEN production` and paste the new token.
3. Run `vercel --prod` to redeploy.
4. Delete the old token on GitHub.

Rotate at once if the token was ever pasted into a chat, a log, an issue or a commit.

## Cloudflare Turnstile

1. In the Cloudflare dashboard open Turnstile and choose Add widget.
2. Add your production hostname, for example `vibecard.vercel.app`, and choose the Managed mode.
3. Copy the site key into `NEXT_PUBLIC_TURNSTILE_SITE_KEY` and the secret key into `TURNSTILE_SECRET_KEY`.

### Test keys

Cloudflare publishes a test pair that always passes. Use it only to check the flow end to end before launch:

- Site key: `1x00000000000000000000AA`
- Secret key: `1x0000000000000000000000000000000AA`

Replace both with real keys before the public launch. With the test pair anyone can call `/api/score` without a real check.

1. Create the widget as above.
2. Run `vercel env rm NEXT_PUBLIC_TURNSTILE_SITE_KEY production` and `vercel env rm TURNSTILE_SECRET_KEY production`.
3. Run `vercel env add NEXT_PUBLIC_TURNSTILE_SITE_KEY production` and `vercel env add TURNSTILE_SECRET_KEY production` with the real values.
4. Run `vercel --prod`. The site key is read at build time, so a redeploy is required.

## Production guard

On Vercel or in any production build, `/api/score` refuses to score when the Turnstile keys are missing. It answers status 500 with the plain text body `Server misconfigured`. This stops a deploy without Turnstile from spending the GitHub token on anyone who calls the route. Permalinks, `/api/card` and `/api/badge` stay available, because they serve cards and are limited per IP.

## Deploy with the Vercel CLI

```sh
npm i -g vercel
vercel login
vercel link
vercel env add GITHUB_TOKEN production
vercel env add NEXT_PUBLIC_TURNSTILE_SITE_KEY production
vercel env add TURNSTILE_SECRET_KEY production
vercel env add SITE_URL production
vercel --prod
```

## Deploy from the dashboard

1. In Vercel choose Add New, Project, and import the GitHub repository.
2. Keep the detected Next.js settings.
3. Add the four environment variables under Settings, Environment Variables, for Production.
4. Deploy.

## After deploying

- Open `/card/pallets/flask` and check that the card renders.
- Run `curl -I "https://YOUR-HOST/api/card?repo=pallets/flask"` and check for status 200 and `content-type: image/png`.
- Paste a permalink into a chat app and check that the preview shows the card.
