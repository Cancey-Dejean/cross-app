/**
 * Rules for stored model configurations, and the one way to search vectors.
 *
 * Every vector search names one model configuration and filters on it, so
 * vectors from different models are never compared. A search request should
 * read the active model once, embed its query with that model, and pass the
 * same model here: the request then stays on one model even if another is
 * activated meanwhile.
 */
import { internal } from "../../_generated/api";
import type { Doc, Id } from "../../_generated/dataModel";
import type { ActionCtx } from "../../_generated/server";
import { findAllowedModel } from "./factory";
import { assertVector } from "./vectors";

/** A stored model this code can still serve, or an error. */
export function requireAllowedModel(model: Doc<"embeddingModels">) {
  const allowed = findAllowedModel(model);
  if (!allowed || allowed.routingKey !== model.routingKey) {
    throw new Error(`Model configuration ${model._id} is not allowlisted`);
  }
  return allowed;
}

/**
 * Narrows a search to one book or one testament. When `bookKey` is set,
 * `testament` is ignored: the book already decides it.
 */
export type VectorScope = { bookKey?: string; testament?: Doc<"books">["testament"] };

/**
 * The filter values stored on a vector. Each names the model as well, because a
 * vector filter cannot combine two fields with "and".
 */
export function vectorScopes(
  modelConfigId: Id<"embeddingModels">,
  book: { bookKey: string; testament: Doc<"books">["testament"] },
) {
  return {
    bookScope: scopeValue(modelConfigId, book.bookKey),
    testamentScope: scopeValue(modelConfigId, book.testament),
  };
}

const scopeValue = (modelConfigId: Id<"embeddingModels">, value: string) =>
  `${modelConfigId}:${value}`;

/** Convex returns 1 to 256 results from a vector search. */
export const MAX_RESULTS = 256;

export type VectorHit = {
  embeddingId: Id<"embeddings_1536">;
  passageId: Id<"passages">;
  score: number;
};

/**
 * The passages nearest to `vector` among one model's vectors, best first,
 * within `scope` if given. Convex runs vector searches only in actions.
 */
export async function nearestPassages(
  ctx: ActionCtx,
  model: Doc<"embeddingModels">,
  vector: number[],
  limit: number,
  scope: VectorScope = {},
): Promise<VectorHit[]> {
  const { routingKey } = requireAllowedModel(model);
  assertVector(vector, model.dimensions);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_RESULTS) {
    throw new Error(`Ask for 1 to ${MAX_RESULTS} results, not ${limit}`);
  }
  switch (routingKey) {
    case "embeddings_1536": {
      const results = await ctx.vectorSearch("embeddings_1536", "by_vector", {
        vector,
        limit,
        // Every branch names the model: see `vectorScopes`.
        filter: (q) =>
          scope.bookKey !== undefined
            ? q.eq("bookScope", scopeValue(model._id, scope.bookKey))
            : scope.testament !== undefined
              ? q.eq("testamentScope", scopeValue(model._id, scope.testament))
              : q.eq("modelConfigId", model._id),
      });
      return await ctx.runQuery(internal.embeddingSearch.hits, {
        modelConfigId: model._id,
        results,
      });
    }
  }
}
