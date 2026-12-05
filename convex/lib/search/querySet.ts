/**
 * The committed evaluation query set (`evaluation/search-queries.json`), as
 * `embeddingMigration:validate` takes it. Bundled with the functions, so that
 * the dashboard validates on the same set as `scripts/validate-model.mjs`
 * (which reads the file itself) and no caller can send another.
 */
import file from "../../../evaluation/search-queries.json";
import type { EvaluationDataset, EvaluationQuery } from "./evaluate";

type QueryFile = {
  version: string;
  status: string;
  reviewedBy?: string | null;
  reviewedOn?: string | null;
  queries: (EvaluationQuery & Record<string, unknown>)[];
};

export function committedQuerySet(source: QueryFile = file as QueryFile): {
  dataset: EvaluationDataset;
  queries: EvaluationQuery[];
} {
  return {
    dataset: {
      version: source.version,
      status: source.status,
      reviewedBy: source.reviewedBy ?? null,
      reviewedOn: source.reviewedOn ?? null,
    },
    // Only the fields the validator accepts: the file also carries notes.
    queries: source.queries.map(({ id, category, query, filters, judgments }) => ({
      id,
      category,
      query,
      ...(filters && { filters }),
      judgments: judgments.map(({ reference, grade }) => ({ reference, grade })),
    })),
  };
}
