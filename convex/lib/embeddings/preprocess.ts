/**
 * The text sent to a provider for a passage or a search query. It depends on
 * the model's `preprocessingVersion`: changing it means a new model
 * configuration and new vectors. Queries and passages always use the same
 * version, so a query vector is comparable with the stored ones.
 */
import type { ModelIdentity } from "./types";

export function documentText(identity: ModelIdentity, text: string) {
  switch (identity.preprocessingVersion) {
    case "1":
      return text;
    default:
      throw new Error(`No preprocessing version "${identity.preprocessingVersion}"`);
  }
}

export function queryText(identity: ModelIdentity, text: string) {
  switch (identity.preprocessingVersion) {
    case "1":
      return text;
    default:
      throw new Error(`No preprocessing version "${identity.preprocessingVersion}"`);
  }
}
