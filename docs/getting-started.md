# Getting started

VibeCard reads a public GitHub repository and returns a 1200x1200 PNG card that scores it across 20 genres, from release discipline and test coverage to issue response and license clarity. Each score comes with one line of evidence taken from the repository's public data. The card has a permalink you can share, and the link preview on social sites and chat apps shows the card itself. There is no login and nothing is stored on the server.

## Paste and go

1. Open the site.
2. Paste a repository URL, such as `https://github.com/pallets/flask`, or the short form `pallets/flask`.
3. Press Score.
4. Download the PNG, copy the permalink, or copy a README badge.

The permalink has the form `/card/owner/repo`, for example `/card/pallets/flask`. Anyone who opens it sees the same card for the rest of the UTC day.

## What the card shows

- **Overall score.** A number from 0 to 100, the mean of 19 genres. Chaos factor is shown on the card but left out of the mean.
- **Archetype and verdict.** A label of three words or fewer and one line that names the strongest and weakest areas.
- **Origin label.** An estimate of whether the repository looks vibe-coded or made by people, read from public signals such as commit sizes, commit message style and config files. It is a heuristic and can be wrong.
- **Key numbers.** Stars, forks, commits in the last 30 days, open issues and releases.
- **Radar.** The six pillars: activity, community, quality, security, docs and design. Each pillar is the mean of its genres.
- **Genre rows.** All 20 genres with a score and a bar.
- **Notes.** The analysis depth and a reminder that every score is an estimate.

Below the card the site shows the evidence line for every genre, the changes most likely to raise the score, and a link to a full analysis page with charts.

## Other views of a card

- **Analysis page** at `/card/owner/repo/analysis`: key numbers, pillars, every origin signal with its points, all 20 genres with evidence, and charts of commit activity, commit sizes, contributors, languages, releases, files and dependencies. Every chart has a table view.
- **Compare** at `/compare?a=owner/repo&b=owner/repo`: two cards side by side with an overlaid radar, the widest gaps and each side's top improvements.
- **README badge**: copy the snippet under any card. Add `&type=origin` to the badge URL for the origin label instead of the score.
- **Explore** at `/explore`: cards for well-known public repositories.
- **Methodology** at `/methodology`: how each genre and signal is computed.
- **Deep pass**: open the deep pass panel under a report, choose OpenAI, Anthropic, Google Gemini or a compatible endpoint, type the model ID and paste your key. It adds 12 code-level genres for that one request.
- **Improvement tips**: up to five genres below 80, ranked by estimated gain to the overall score, with one action each and a prompt you can paste into a coding assistant. Reports export as JSON or Markdown.

## Next steps

- [How scoring works](how-scoring-works.md)
- [API](api.md)
- [FAQ](faq.md)
