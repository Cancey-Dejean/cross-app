/**
 * Coverage: how many of a translation's passages have a current vector for a
 * model. Reads the small `embeddingRecords` rows, never the vectors.
 */
import { v, type ObjectType } from "convex/values";

import { internal } from "../../_generated/api";
import type { ActionCtx } from "../../_generated/server";
import type { Id } from "../../_generated/dataModel";
import * as fields from "../fields";
import { SEARCH_KINDS, SEARCH_TRANSLATION } from "../search/corpus";

/** Passages per query. Each also reads one small record. */
export const PAGE_SIZE = 256;
/** Keys of passages without a current vector, to show in the result. */
export const EXAMPLES = 5;

/** Which vectors to count: one model, one translation, some passage kinds. */
export const scope = {
  modelConfigId: v.id("embeddingModels"),
  translationCode: v.string(),
  kinds: v.array(fields.passageKind),
};
export type Scope = ObjectType<typeof scope>;

/** What a model must cover to serve search: every passage search reads. */
export function searchCorpus(modelConfigId: Id<"embeddingModels">): Scope {
  return { modelConfigId, translationCode: SEARCH_TRANSLATION, kinds: [...SEARCH_KINDS] };
}

export type Coverage = {
  passages: number;
  current: number;
  stale: number;
  missing: number;
  /** A few passages that need a vector. */
  examples: string[];
};

export type Page = Coverage & { cursor?: string; done: boolean };

/** Walks every passage in scope, one page per query. */
export async function measureCoverage(ctx: ActionCtx, args: Scope): Promise<Coverage> {
  const total: Coverage = { passages: 0, current: 0, stale: 0, missing: 0, examples: [] };
  let cursor: string | undefined;
  for (;;) {
    const result: Page = await ctx.runQuery(internal.embeddingCoverage.page, {
      ...args,
      cursor,
    });
    total.passages += result.passages;
    total.current += result.current;
    total.stale += result.stale;
    total.missing += result.missing;
    total.examples.push(...result.examples.slice(0, EXAMPLES - total.examples.length));
    if (result.done) return total;
    cursor = result.cursor;
  }
}

