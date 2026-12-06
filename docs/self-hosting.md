# Self-hosting

VibeCard runs on any machine with Node.js 20.9 or later. No Docker image, database or cache service is needed.

## Steps

```sh
git clone https://github.com/Amrit-droid-og/vibecard.git
cd vibecard
npm ci
cp .env.example .env.local
# edit .env.local, see below
npm run build
npm start
```

The app listens on port 3000. Set `PORT` to change it, for example `PORT=8080 npm start`.

## Environment

Set these in `.env.local` or in the process environment:

- `GITHUB_TOKEN`: a fine-grained token with public repository read access. See [deployment](deployment.md) for the exact settings.
- `SITE_URL`: the public base URL, for example `https://cards.example.com`. Permalinks and OG tags use it.
- `NEXT_PUBLIC_TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY`: Cloudflare Turnstile keys. `npm start` is a production build, so `/api/score` answers `Server misconfigured` without them. `npm run dev` runs without them.

`NEXT_PUBLIC_TURNSTILE_SITE_KEY` is read at build time. Run `npm run build` again after changing it.

## Behind a reverse proxy

Outside Vercel the app reads the client address from the `X-Real-IP` header and ignores `X-Forwarded-For`, which clients can forge. Configure the proxy to set `X-Real-IP` to the client address. Without it every visitor shares one rate limit bucket.

For nginx:

```nginx
proxy_set_header X-Real-IP $remote_addr;
proxy_set_header Host $host;
```

## Rate limits are per instance

The per-IP limits (10 scoring requests per hour, 40 uncached repositories per 10 minutes) and the card cache live in the memory of each Node.js process. Running several instances gives each one its own counters and cache, and a restart clears them. GitHub's own quota for the token is shared across all instances, and the app returns a plain error when fewer than 10 percent of its calls remain.
