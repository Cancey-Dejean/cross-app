/**
 * Coverage of a model over a translation's passages (`lib/embeddings/coverage.ts`).
 * Marking a model `ready` goes through `embeddingMigration:validate`, which
 * checks coverage first.
 */
import { v } from "convex/values";

import { internalAction, internalQuery } from "./_generated/server";
import { passagesAfter, vectorState } from "./lib/embeddings/corpus";
import {
  type Coverage,
  EXAMPLES,
  measureCoverage,
  PAGE_SIZE,
  type Page,
  scope,
} from "./lib/embeddings/coverage";
import { requireRecordedApproval } from "./lib/translations";

export const page = internalQuery({
  args: { ...scope, cursor: v.optional(v.string()) },
  handler: async (ctx, args): Promise<Page> => {
    const { translation } = await requireRecordedApproval(ctx, args.translationCode);
    const rows = await passagesAfter(ctx, translation._id, args.cursor, PAGE_SIZE);
    const result: Page = {
      passages: 0,
      current: 0,
      stale: 0,
      missing: 0,
      examples: [],
      cursor: rows.at(-1)?.key,
      done: rows.length < PAGE_SIZE,
    };
    for (const passage of rows) {
      if (!args.kinds.includes(passage.kind)) continue;
      const state = await vectorState(ctx, passage, args.modelConfigId);
      result.passages++;
      result[state]++;
      if (state !== "current" && result.examples.length < EXAMPLES) {
        result.examples.push(passage.key);
      }
    }
    return result;
  },
});

/** Coverage of one model over one translation's passages. */
export const check = internalAction({
  args: scope,
  handler: (ctx, args): Promise<Coverage> => measureCoverage(ctx, args),
});
