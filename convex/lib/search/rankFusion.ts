/**
 * Reciprocal rank fusion (plan section 8, step 5). Keyword and vector scores
 * cannot be compared, so only ranks count: each list adds
 * `weight / (k + rank)` to the passages it found, ranks counted from 1.
 */

export type Channel = "keyword" | "vector";

export type RankingConfig = {
  /** Reported with results, so evaluations can tell configurations apart. */
  version: string;
  k: number;
  weights: Record<Channel, number>;
};

/** Equal weights until the evaluation in P4.6 gives a reason to tune them. */
export const RANKING: RankingConfig = {
  version: "1",
  k: 60,
  weights: { keyword: 1, vector: 1 },
};

export type Fused<Id extends string> = {
  id: Id;
  score: number;
  /** Where each channel ranked it, from 1. Missing if the channel did not find it. */
  ranks: Partial<Record<Channel, number>>;
};

/**
 * The lists merged into one, best first. Ties go to the better single rank,
 * then to keyword matches, then to the id, so the order never depends on
 * chance. A repeated id counts at its first rank only.
 */
export function fuse<Id extends string>(
  lists: Partial<Record<Channel, readonly Id[]>>,
  config: RankingConfig = RANKING,
): Fused<Id>[] {
  const byId = new Map<Id, Fused<Id>>();
  for (const channel of ["keyword", "vector"] as const) {
    (lists[channel] ?? []).forEach((id, index) => {
      const entry = byId.get(id) ?? { id, score: 0, ranks: {} };
      if (entry.ranks[channel] !== undefined) return;
      const rank = index + 1;
      entry.ranks[channel] = rank;
      entry.score += config.weights[channel] / (config.k + rank);
      byId.set(id, entry);
    });
  }
  const best = (entry: Fused<Id>) => Math.min(...Object.values(entry.ranks));
  return [...byId.values()].sort(
    (a, b) =>
      b.score - a.score ||
      best(a) - best(b) ||
      Number(b.ranks.keyword !== undefined) - Number(a.ranks.keyword !== undefined) ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}
