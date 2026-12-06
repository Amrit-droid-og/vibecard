# FAQ

## What does VibeCard need from me

Only a public GitHub repository URL. There is no account, no login and no email.

## Does it store anything about me or the repositories I score

No. Cards are computed from public data and cached in memory for the current UTC day. There is no database. A deep pass key is used for one request and never stored.

## Why did my score not change after I pushed a fix

Standard scores are computed against UTC midnight, so a card is stable within a UTC day. After the next UTC midnight the card is scored again and reflects the change.

## How accurate is the origin label

It is an estimate. On 25 public repositories with known histories, the standard pass labelled 24 correctly. Repositories with few commits and no strong signals are the hardest to read. The analysis page shows every signal and its points, so you can check the reasoning.

## Why does a genre say not scored

A source the genre depends on, such as the deps.dev package index, could not be reached. That genre is set to 50 and named on the card in a line that starts with "Not scored:". Try again later for a full card.

## Can I score a private repository

No. VibeCard reads public data only, and a private repository answers "Repo not found."

## Can I put the score in my README

Yes. Below each card there is a badge snippet to copy. It links back to the card and updates when the card does.

## Can I run it myself

Yes. The code is MIT licensed. See [self-hosting](self-hosting.md) and [deployment](deployment.md).
