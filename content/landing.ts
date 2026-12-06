/**
 * Landing page copy and the gallery list. Kept apart from the components so the copy gate
 * (scripts/check-copy.sh) scans it as a public surface.
 */

/** Well-known public repos shown as example cards. Large projects only, never small ones. */
export const GALLERY_REPOS = [
  "pallets/flask",
  "expressjs/express",
  "react/react",
  "BurntSushi/ripgrep",
  "vercel/next.js",
  "microsoft/vscode",
  "torvalds/linux",
  "python/cpython",
  "rust-lang/rust",
  "golang/go",
  "nodejs/node",
  "kubernetes/kubernetes",
  "django/django",
  "vuejs/core",
  "sveltejs/svelte",
  "denoland/deno",
  "rails/rails",
  "tailwindlabs/tailwindcss",
  "vitejs/vite",
  "neovim/neovim",
] as const;

export const HERO_TITLE = "Score any public GitHub repository";
export const HERO_LINE = "Paste a repository URL and get a card that scores it across 20 genres, with the evidence behind every score.";

export const STEPS: { title: string; body: string }[] = [
  {
    title: "Paste a repository",
    body: "Enter a public GitHub URL or owner/repo. No account and no key.",
  },
  {
    title: "VibeCard reads public data",
    body: "Commits, issues, pull requests, releases, the file tree, the README and the dependency index, then scores 20 genres in six pillars.",
  },
  {
    title: "Share the card",
    body: "Download the PNG, copy a permalink whose link preview is the card, or add a README badge.",
  },
];

export const FAQ: { q: string; a: string }[] = [
  {
    q: "What does VibeCard need from me",
    a: "Only a public GitHub repository URL. There is no account, no login and no email.",
  },
  {
    q: "Does it store anything",
    a: "No. Cards are computed from public data and cached in memory for the current UTC day. There is no database.",
  },
  {
    q: "Why did my score not change after a push",
    a: "Scores are computed against UTC midnight. A card is stable within a UTC day and changes when the repo's GitHub data changes.",
  },
  {
    q: "How accurate is the origin label",
    a: "It is an estimate. On 25 public repositories with known histories it labelled 24 correctly. The analysis page lists every signal and its points.",
  },
  {
    q: "Why does a genre say not scored",
    a: "A data source it needs did not answer. That genre counts as 50 and is named on the card in a line that starts with Not scored.",
  },
  {
    q: "Can I score a private repository",
    a: "No. VibeCard reads public data only, so a private repository answers Repo not found.",
  },
  {
    q: "Can I add the score to my README",
    a: "Yes. Every card has a badge snippet to copy. The badge links back to the card.",
  },
  {
    q: "Can I run it myself",
    a: "Yes. The code is MIT licensed, and the docs cover deployment and self-hosting.",
  },
];

export const REPO_URL = "https://github.com/Amrit-droid-og/vibecard";
export const DOCS_URL = `${REPO_URL}/tree/main/docs`;
export const LICENSE_URL = `${REPO_URL}/blob/main/LICENSE`;
