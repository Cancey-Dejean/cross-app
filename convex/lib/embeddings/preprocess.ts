/**
 * The text sent to a provider for a passage. It depends on the model's
 * `preprocessingVersion`: changing it means a new model configuration and new
 * vectors.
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
