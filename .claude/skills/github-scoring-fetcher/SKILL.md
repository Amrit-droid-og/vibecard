---
name: github-scoring-fetcher
description: Fetch and normalize GitHub repo data for all 12 scoring genres. Use when implementing or debugging the data layer.
---

1. Accept a GitHub repo URL or an owner/repo slug. Normalize both forms.
2. Issue one batched GraphQL query returning: repository metadata (name, description, createdAt, pushedAt, stargazerCount, forkCount, primaryLanguage, licenseInfo, topics, homepageUrl), the last 100 commits with dates and authors, issue counts and mean time-to-close over the last 50, PR counts and mean merge time over the last 30, and the language breakdown.
3. Fall back to REST only for data GraphQL lacks, such as lockfile contents or workflow file presence. Cache every response with its ETag and send If-None-Match on repeat calls.
4. Return a normalized RepoData object typed in /lib/types.ts. No scoring logic in this layer.
5. Check X-RateLimit-Remaining before each call. Below 10 percent, throw a typed RateLimitError carrying the reset time, which the UI renders as plain text.
6. Handle 404 with a typed NotFoundError. Handle private repos the same way as missing ones.
