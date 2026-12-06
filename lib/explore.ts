/**
 * Curated public repos for the explore page and the sitemap: links only, no scores, so the
 * page is static and costs no GitHub calls. Each link opens a card computed on demand.
 */
export const EXPLORE_GROUPS: { label: string; repos: string[] }[] = [
  { label: "JavaScript and TypeScript", repos: ["expressjs/express", "facebook/react", "vercel/next.js", "vuejs/core", "sveltejs/svelte", "microsoft/TypeScript", "denoland/deno", "oven-sh/bun", "vitejs/vite", "nodejs/node"] },
  { label: "Python", repos: ["pallets/flask", "django/django", "fastapi/fastapi", "psf/requests", "pandas-dev/pandas", "numpy/numpy", "astral-sh/ruff", "pydantic/pydantic", "scrapy/scrapy", "httpie/cli"] },
  { label: "Rust", repos: ["BurntSushi/ripgrep", "sharkdp/bat", "tokio-rs/tokio", "rust-lang/rust", "astral-sh/uv", "zed-industries/zed", "alacritty/alacritty", "serde-rs/serde"] },
  { label: "Go", repos: ["golang/go", "junegunn/fzf", "charmbracelet/bubbletea", "gin-gonic/gin", "spf13/cobra", "hashicorp/terraform", "prometheus/prometheus", "caddyserver/caddy"] },
  { label: "Developer tools", repos: ["git/git", "neovim/neovim", "microsoft/vscode", "docker/compose", "kubernetes/kubernetes", "backstage/backstage", "grafana/grafana", "supabase/supabase"] },
];

export const EXPLORE_REPOS: string[] = EXPLORE_GROUPS.flatMap((g) => g.repos);
