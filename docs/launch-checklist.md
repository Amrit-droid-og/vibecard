# Launch checklist

Marked `[x]` when done, `[ ]` when not done. Production runs at https://vibecard-ecru.vercel.app.

## Before the public launch

- [ ] **Replace the always-pass Cloudflare Turnstile test keys with real keys.** Production uses the test pair, which accepts any token. Create a widget in the Cloudflare dashboard under Turnstile, Add widget, with the hostname `vibecard-ecru.vercel.app`, then follow [deployment](deployment.md#test-keys) and redeploy.
- [ ] **Set `GITHUB_TOKEN` in Vercel production.** It is not set, so cards answer "The server has no GitHub token configured." Create a fine-grained token with public repository read access only (GitHub: Settings, Developer settings, Personal access tokens, Fine-grained tokens), then run `vercel env add GITHUB_TOKEN production` and `vercel --prod`.
- [ ] **Upload the social preview image.** On GitHub open the repository's Settings, General, Social preview, Edit, Upload an image, and choose `assets/social-preview.png`.
- [ ] **Apply branch protection on `main`.** Settings, Branches, Add classic branch protection rule. Branch name pattern `main`. Turn on Require a pull request before merging with 1 required approval, and Require status checks to pass with the `check` job from the ci workflow. Leave Allow force pushes off. With one maintainer, also allow administrators to bypass, or nobody can merge.
- [ ] **Rotate `GITHUB_TOKEN` if it was ever exposed.** Generate a new token, replace it in Vercel, redeploy, then delete the old one.
- [ ] **Decide on the domain.** Every card prints `vibecard.dev` in its footer. Register that domain and add it in Vercel under Settings, Domains, then set `SITE_URL` to it and re-render the video with the new site line, or change the footer text before launch.

## Repository

- [x] Public repository created and `main` pushed
- [x] Description and topics applied
- [x] CI passes on `main`
- [x] License, security policy, contributing guide, code of conduct and templates in place
- [x] Private vulnerability reporting and Dependabot alerts turned on
- [x] Tag `v1.0.0` pushed, with no release body

## Product

- [x] Docs written and gated by the copy check
- [x] Landing page, 20 card gallery, 404 page, favicons and OG image deployed
- [x] Video files and README demo loop exported

## Deployment

- [x] Production deploy on Vercel
- [x] `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` and `SITE_URL` set in production
- [x] Landing page, OG image, robots, sitemap, 404 and error states checked on production
- [ ] A scored card, the permalink image and `HEAD /api/card` checked on production, once `GITHUB_TOKEN` is set

## Launch, a later phase

- [ ] Show HN post
- [ ] X and Bluesky thread
- [ ] LinkedIn post
- [ ] dev.to article
- [ ] Reddit posts, one community a day
- [ ] Product Hunt listing
