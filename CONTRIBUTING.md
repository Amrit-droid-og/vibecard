# Contributing

Thanks for helping with VibeCard. Issues and pull requests are welcome.

## Set up

1. Install Node 20.9 or later.
2. Run `npm ci`.
3. Copy `.env.example` to `.env.local` and set `GITHUB_TOKEN` to a fine-grained token with public repository read access.
4. Run `npm run dev` and open http://localhost:3000.

Tests mock every network call, so `npm run test` needs no token.

## Before you open a pull request

Run these and make sure each one exits 0:

```sh
npm run check:copy
npm run test:copy-gate
npm run test
npm run check:samples
npm run build
```

`npm run check:copy` also runs as a pre-commit hook.

## Copy rules

Every string a visitor can see follows the same rules: the card, the site, the README, the docs, error messages, alt text and commit messages.

- Sentence case, no exclamation marks, no rhetorical questions.
- No emoji. Use SVG paths or plain text labels for markers.
- No em dashes or en dashes.
- No stock marketing words. The full list is in `scripts/check-copy.sh`.
- Error messages say what went wrong and what to do, plainly.

The copy gate enforces these, so a failing `npm run check:copy` names the file and line.

## Scoring changes

- Each genre lives in its own file in `lib/scoring/`, is a pure function and has a JSDoc comment.
- A genre returns a score from 0 to 100 and an evidence line under 70 characters.
- Add or update tests in `tests/scoring.test.ts` with the change.
- If the change moves a sample card, regenerate the samples and say so in the pull request.

## Commit messages

One line in sentence case that says what changed. The commit message hook applies the copy rules to messages too.

## Code of conduct

This project follows the [Contributor Covenant](CODE_OF_CONDUCT.md). Report security problems as described in [SECURITY.md](SECURITY.md), not in a public issue.
