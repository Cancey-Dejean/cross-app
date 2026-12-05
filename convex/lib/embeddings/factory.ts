/**
 * The allowlist of model configurations this code can serve, and the factory
 * that builds a provider for one. A configuration stored in the database must
 * match an entry here exactly; anything else is refused. Credentials come from
 * the environment, never from the database.
 */
import { EMBEDDING_DIMENSIONS } from "../fields";
import { openAiProvider } from "./providers/openai";
import type { EmbeddingProvider, ModelIdentity } from "./types";

export type AllowedModel = ModelIdentity & {
  /** The table and vector index that store this model's vectors. */
  routingKey: "embeddings_1536";
};

export const ALLOWED_MODELS: readonly AllowedModel[] = [
  {
    provider: "openai",
    model: "text-embedding-3-small",
    dimensions: EMBEDDING_DIMENSIONS,
    revision: "2026-12-03",
    preprocessingVersion: "1",
    routingKey: "embeddings_1536",
  },
  // Phase 7 target (owner's choice, 2026-12-04): the larger model, shortened to
  // the same size by the API's `dimensions`, so it shares the table and index.
  // Its vectors are not comparable with the first entry's: every search still
  // names one model. ADR 0013.
  {
    provider: "openai",
    model: "text-embedding-3-large",
    dimensions: EMBEDDING_DIMENSIONS,
    revision: "2026-12-04",
    preprocessingVersion: "1",
    routingKey: "embeddings_1536",
  },
];

const IDENTITY_KEYS = [
  "provider",
  "model",
  "dimensions",
  "revision",
  "preprocessingVersion",
] as const satisfies readonly (keyof ModelIdentity)[];

export function findAllowedModel(identity: ModelIdentity) {
  return ALLOWED_MODELS.find((allowed) =>
    IDENTITY_KEYS.every((key) => allowed[key] === identity[key]),
  );
}

/** Server-only settings the providers read. */
export type ProviderEnv = { OPENAI_API_KEY?: string };

export function createProvider(
  identity: ModelIdentity,
  env: ProviderEnv = { OPENAI_API_KEY: process.env.OPENAI_API_KEY },
  send: typeof fetch = fetch,
): EmbeddingProvider {
  const allowed = findAllowedModel(identity);
  if (!allowed) {
    throw new Error(
      `Model configuration ${identity.provider}/${identity.model} is not allowlisted`,
    );
  }
  switch (allowed.provider) {
    case "openai": {
      const key = env.OPENAI_API_KEY?.trim();
      if (!key) throw new Error("OPENAI_API_KEY is not set");
      return openAiProvider(allowed, key, send);
    }
    default:
      throw new Error(`No adapter for provider "${allowed.provider}"`);
  }
}
