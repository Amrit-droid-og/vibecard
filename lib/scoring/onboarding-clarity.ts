import type { RepoData } from "../types";
import { type GenreResult, evidence } from "./evidence";
import { boolScore, finalize, hasFileIn, weighted } from "./signals";

const SETUP_HEADING_RE = /^#{1,4}\s*(install(ation|ing)?|getting started|get started|setup|set up|quick ?start|building|build from source|development|local development|usage)\b/im;

/**
 * Onboarding clarity: what a new contributor finds first. A contributing guide, issue and
 * pull request templates, setup or install steps in the README, and a code of conduct.
 */
export function scoreOnboardingClarity(data: RepoData): GenreResult {
  const files = data.files;
  const contributing = hasFileIn(files, ["CONTRIBUTING.md", "CONTRIBUTING.rst", "CONTRIBUTING.txt", "CONTRIBUTING"], ["", ".github", "docs"]);
  const issueTemplates = files.some((f) => /^\.github\/ISSUE_TEMPLATE(\/|\.md$)/i.test(f.path)) || hasFileIn(files, ["ISSUE_TEMPLATE.md"], ["", ".github", "docs"]);
  const prTemplate =
    files.some((f) => /^\.github\/PULL_REQUEST_TEMPLATE\//i.test(f.path)) ||
    hasFileIn(files, ["pull_request_template.md", "PULL_REQUEST_TEMPLATE.md"], ["", ".github", "docs"]);
  const setup = SETUP_HEADING_RE.test(data.readme ?? "");
  const conduct = hasFileIn(files, ["CODE_OF_CONDUCT.md", "CODE_OF_CONDUCT.rst", "CODE_OF_CONDUCT"], ["", ".github", "docs"]);

  return {
    score: finalize(
      weighted(
        [
          [boolScore(contributing), 0.3],
          [boolScore(setup), 0.25],
          [boolScore(issueTemplates), 0.2],
          [boolScore(prTemplate), 0.15],
          [boolScore(conduct), 0.1],
        ],
        0,
      ),
    ),
    evidence: evidence([
      contributing ? "Contributing guide" : "No contributing guide",
      setup ? "setup steps in README" : "no setup steps in README",
      issueTemplates ? "issue templates" : "no issue templates",
      prTemplate ? "PR template" : null,
      conduct ? "code of conduct" : null,
    ]),
  };
}
