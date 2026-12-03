/**
 * Coverage of a model over a translation's passages (`lib/embeddings/coverage.ts`),
 * and the gate that marks a model `ready` only when it is complete.
 */
import { v } from "convex/values";

import { internal } from "./_generated/api";
import { internalAction, internalMutation, internalQuery } from "./_generated/server";
import { passagesAfter, vectorState } from "./lib/embeddings/corpus";
import {
  type Coverage,
  EXAMPLES,
  measureCoverage,
  PAGE_SIZE,
  type Page,
  scope,
} from "./lib/embeddings/coverage";
import { requireAllowedModel } from "./lib/embeddings/registry";
import { requireDoc } from "./lib/require";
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

export const setReady = internalMutation({
  args: { modelConfigId: v.id("embeddingModels") },
  handler: async (ctx, { modelConfigId }) => {
    const model = await requireDoc(ctx, modelConfigId);
    requireAllowedModel(model);
    if (model.status === "retired") throw new Error(`Model ${model._id} is retired`);
    if (model.status === "building") await ctx.db.patch(model._id, { status: "ready" });
  },
});

/**
 * Marks a model `ready` when every passage in scope has a current vector, and
 * there is at least one. Otherwise changes nothing. Either way it returns the
 * coverage it measured. Quality checks (Phase 4) come before activation.
 */
export const markReady = internalAction({
  args: scope,
  handler: async (ctx, args): Promise<Coverage & { ready: boolean }> => {
    const coverage = await measureCoverage(ctx, args);
    const ready = coverage.passages > 0 && coverage.current === coverage.passages;
    if (ready) {
      await ctx.runMutation(internal.embeddingCoverage.setReady, {
        modelConfigId: args.modelConfigId,
      });
    }
    return { ...coverage, ready };
  },
});
