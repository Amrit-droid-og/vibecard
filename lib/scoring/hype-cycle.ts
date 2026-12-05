import type { RepoData } from "../types";
import { finalize, interpolate, repoAgeDays, weighted } from "./signals";

/**
 * Hype cycle: stars per day since creation on a log-like curve, plus forks per star as a
 * sign the attention turns into use. Zero stars scores 0; forks per star needs stars.
 */
export function scoreHypeCycle(data: RepoData, nowMs: number): number {
  const starsPerDay = Math.max(0, data.stars) / repoAgeDays(data, nowMs);
  const starScore = interpolate(starsPerDay, [[0, 0], [0.01, 15], [0.1, 35], [1, 60], [10, 85], [50, 100]]);

  const forkScore =
    data.stars <= 0 ? null : interpolate(Math.max(0, data.forks) / data.stars, [[0, 0], [0.05, 40], [0.15, 75], [0.3, 100]]);

  return finalize(weighted([[starScore, 0.75], [forkScore, 0.25]], 0));
}
