/**
 * The embedding provider contract (plan section 7). Search and indexing code
 * depend on this, never on a provider's SDK or HTTP API.
 */

/** Matches `fields.embeddingModelIdentity`: what makes vectors comparable. */
export type ModelIdentity = {
  provider: string;
  model: string;
  dimensions: number;
  /** Our own label; see ADR 0004. */
  revision: string;
  preprocessingVersion: string;
};

/** Vectors in input order, with the tokens the provider billed. */
export type Embedded = { vectors: number[][]; tokens: number };

export interface EmbeddingProvider {
  readonly identity: ModelIdentity;
  embedQuery(text: string): Promise<{ vector: number[]; tokens: number }>;
  embedDocuments(texts: readonly string[]): Promise<Embedded>;
}
