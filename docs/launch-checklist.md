# Launch checklist

Marked `[x]` when done, `[ ]` when not done.

## Before the public launch

- [ ] Replace the always-pass Cloudflare Turnstile test keys with real keys, then redeploy. See [deployment](deployment.md#test-keys).
- [ ] Set `GITHUB_TOKEN` in Vercel production to a fine-grained token with public repository read access only.
- [ ] Upload `assets/social-preview.png` in GitHub: Settings, General, Social preview, Edit, Upload an image.
- [ ] Apply branch protection on `main`: Settings, Branches, Add branch ruleset.
- [ ] Rotate `GITHUB_TOKEN` if it was ever exposed.

## Repository

- [x] Public repository created and `main` pushed
- [x] Description and topics applied
- [x] CI passes on `main`
- [x] License, security policy, contributing guide, code of conduct and templates in place
- [x] Private vulnerability reporting and Dependabot alerts turned on

## Product

- [x] Docs written and gated by the copy check
- [ ] Landing page, gallery, 404 page, favicons and OG image deployed
- [ ] Video files and README demo loop exported

## Deployment

- [ ] Production deploy on Vercel
- [ ] Production environment variables set
- [ ] Production checks run: landing page, a scored card, permalink, OG image, error states

## Launch, a later phase

- [ ] Show HN post
- [ ] X and Bluesky thread
- [ ] LinkedIn post
- [ ] dev.to article
- [ ] Reddit posts, one community a day
- [ ] Product Hunt listing
