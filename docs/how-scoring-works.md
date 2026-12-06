# How scoring works

The standard pass scores 20 genres from public GitHub data and the deps.dev package index. Every genre returns a score from 0 to 100, where higher is better, and one evidence line. The overall score is the mean of 19 genres: every standard genre except Chaos factor, which is reported separately because a high or low value is neither good nor bad on its own.

Scores are computed against UTC midnight. A card is stable within a UTC day and changes when the repo's GitHub data changes.

All scores are heuristic estimates from public data. They can be wrong, and they say nothing about the people behind a project.

## Pillars

Each genre belongs to one of six pillars. A pillar score is the mean of its genres and is drawn on the card's radar.

| Pillar | Genres |
| --- | --- |
| Activity | Heat, Abandonment risk, Release discipline |
| Community | Community pulse, Hype cycle, Issue responsiveness, Contributor diversity |
| Quality | Test signal, CI rigor |
| Security | Security posture, Tooling currency, Dependency hygiene |
| Docs | Doc gospel, API stability, Onboarding clarity, License clarity |
| Design | Pattern originality, Code aesthetics, Maintainability, Chaos factor |

## The 20 standard genres

**1. Heat.** How active the repository is right now. It looks at how recently someone pushed, how many commits landed in the last 30 days and how long pull requests take to merge.

**2. Pattern originality.** Whether the project looks like its own work or an untouched starter template. It looks for leftover template files, the variety of file types and folder layouts that go beyond the usual defaults.

**3. Security posture.** Whether the basics of security are in place. It checks for a security policy, an automatic dependency update bot, code scanning, a lockfile and known advisories against the dependencies.

**4. Doc gospel.** How well the README and docs explain the project. It weighs README length, code examples, a docs folder, an examples folder and API documentation.

**5. Test signal.** How much testing the repository shows. It compares the number of test files with the number of source files and checks for CI and coverage configuration.

**6. Community pulse.** How many people are involved lately. It counts distinct people among recent commits, measures how quickly issues close and checks whether discussions are enabled.

**7. Abandonment risk.** How likely the project is to be left behind. It looks at time since the last commit, issues that have gone stale and whether dependencies are kept up. A score of 100 means low risk.

**8. Code aesthetics.** Whether the code follows a consistent style. It checks for lint and formatter config, consistent file naming and very large files.

**9. Tooling currency.** How current the tools and libraries are. It measures the age of the dependency releases in use and whether the main framework is on a recent major version.

**10. Hype cycle.** How much attention the project gets. It uses stars per day since creation and forks per star.

**11. Maintainability.** How easy the source should be to change. It looks at typical file size, the density of TODO comments and the length of functions in sampled files.

**12. Dependency hygiene.** How carefully dependencies are declared. It checks lockfile pinning, open-ended version ranges, the number of dependencies and whether the manifest is tidy.

**13. Release discipline.** Whether the project ships in a predictable way. It counts tagged releases, checks for semantic version tags and measures the time between releases.

**14. CI rigor.** How thorough the automated checks are. It looks for workflows that build, lint and test, that run on pull requests and that cover more than one environment.

**15. Issue responsiveness.** How the project handles reported problems. It measures how long issues take to close, the ratio of open to closed issues and the size of the stale backlog.

**16. Contributor diversity.** How much the project depends on a few people. It estimates the bus factor, counts merged pull requests from people outside the core team and checks how commits spread across authors.

**17. API stability.** Whether users can rely on the public interface. It looks at how often major versions change, whether there is a CHANGELOG file or migration guide, and whether deprecations are marked.

**18. Onboarding clarity.** How easy it is for a newcomer to start. It checks for a contributing guide, issue and pull request templates and setup steps in the README.

**19. License clarity.** Whether the terms of use are clear. It looks for a recognized SPDX license, a license file and a license declared in the package manifest.

**20. Chaos factor.** How much the repository sprawls. It counts languages with a real share of the code, configs that contradict each other and stray files at the top level. It is reported as is and is not part of the overall score.

When a source such as deps.dev or the raw file host cannot be reached, the genres that depend on it are marked not scored at 50, and the card shows a line that starts with "Not scored:" and names them. The rest of the card is still scored.

## Origin label

The origin label estimates whether a repository looks vibe-coded or made by people. It adds points for signals such as coding assistant config files and commit trailers, very large commits, many added lines per active day with little rewriting, and long bulleted commit bodies. It takes points away for informal commit subjects, reviewed pull requests, many authors and a history that started before 2022. Bot commits, merges and dependency bumps are left out. A total of 40 or more reads as vibe-coded. The analysis page lists every signal with its points.

## Deep pass

A visitor who brings their own key for OpenAI, Anthropic or Google Gemini can run a deep pass. It reads a bounded sample of source files and adds 12 code-level genres, for 32 in all: architecture coherence, abstraction discipline, error handling depth, edge case coverage, naming precision, state predictability, performance awareness, security boundary rigor, test meaningfulness, domain modeling, dead code restraint and refactor readiness. The deep pass overall is the mean of 31 genres. The key is sent with that one request, used for that request only and never stored on the server. Deep pass results are never cached and never appear on permalinks, badges or comparisons.
