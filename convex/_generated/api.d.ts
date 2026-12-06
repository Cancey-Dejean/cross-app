/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as adminEmbeddingActions from "../adminEmbeddingActions.js";
import type * as adminEmbeddings from "../adminEmbeddings.js";
import type * as compare from "../compare.js";
import type * as crons from "../crons.js";
import type * as crossReferences from "../crossReferences.js";
import type * as embeddingAdmin from "../embeddingAdmin.js";
import type * as embeddingCoverage from "../embeddingCoverage.js";
import type * as embeddingCutover from "../embeddingCutover.js";
import type * as embeddingJobs from "../embeddingJobs.js";
import type * as embeddingMigration from "../embeddingMigration.js";
import type * as embeddingSearch from "../embeddingSearch.js";
import type * as explore from "../explore.js";
import type * as fullImport from "../fullImport.js";
import type * as ingestion from "../ingestion.js";
import type * as lib_admin from "../lib/admin.js";
import type * as lib_chapters from "../lib/chapters.js";
import type * as lib_counterparts from "../lib/counterparts.js";
import type * as lib_embeddings_corpus from "../lib/embeddings/corpus.js";
import type * as lib_embeddings_coverage from "../lib/embeddings/coverage.js";
import type * as lib_embeddings_factory from "../lib/embeddings/factory.js";
import type * as lib_embeddings_gates from "../lib/embeddings/gates.js";
import type * as lib_embeddings_jobs from "../lib/embeddings/jobs.js";
import type * as lib_embeddings_models from "../lib/embeddings/models.js";
import type * as lib_embeddings_preprocess from "../lib/embeddings/preprocess.js";
import type * as lib_embeddings_providers_openai from "../lib/embeddings/providers/openai.js";
import type * as lib_embeddings_registry from "../lib/embeddings/registry.js";
import type * as lib_embeddings_store from "../lib/embeddings/store.js";
import type * as lib_embeddings_types from "../lib/embeddings/types.js";
import type * as lib_embeddings_vectors from "../lib/embeddings/vectors.js";
import type * as lib_explore from "../lib/explore.js";
import type * as lib_fields from "../lib/fields.js";
import type * as lib_http from "../lib/http.js";
import type * as lib_importChapter from "../lib/importChapter.js";
import type * as lib_importCrossReferences from "../lib/importCrossReferences.js";
import type * as lib_ingest_allowlist from "../lib/ingest/allowlist.js";
import type * as lib_ingest_books from "../lib/ingest/books.js";
import type * as lib_ingest_crossReferences from "../lib/ingest/crossReferences.js";
import type * as lib_ingest_datasets from "../lib/ingest/datasets.js";
import type * as lib_ingest_hash from "../lib/ingest/hash.js";
import type * as lib_ingest_parse from "../lib/ingest/parse.js";
import type * as lib_ingest_source from "../lib/ingest/source.js";
import type * as lib_ingest_versification from "../lib/ingest/versification.js";
import type * as lib_links from "../lib/links.js";
import type * as lib_passages_book from "../lib/passages/book.js";
import type * as lib_passages_chunk from "../lib/passages/chunk.js";
import type * as lib_passages_sync from "../lib/passages/sync.js";
import type * as lib_related from "../lib/related.js";
import type * as lib_require from "../lib/require.js";
import type * as lib_retry from "../lib/retry.js";
import type * as lib_search_books from "../lib/search/books.js";
import type * as lib_search_corpus from "../lib/search/corpus.js";
import type * as lib_search_deduplicate from "../lib/search/deduplicate.js";
import type * as lib_search_errors from "../lib/search/errors.js";
import type * as lib_search_evaluate from "../lib/search/evaluate.js";
import type * as lib_search_evaluation from "../lib/search/evaluation.js";
import type * as lib_search_filters from "../lib/search/filters.js";
import type * as lib_search_gateway from "../lib/search/gateway.js";
import type * as lib_search_hits from "../lib/search/hits.js";
import type * as lib_search_limits from "../lib/search/limits.js";
import type * as lib_search_metrics from "../lib/search/metrics.js";
import type * as lib_search_query from "../lib/search/query.js";
import type * as lib_search_querySet from "../lib/search/querySet.js";
import type * as lib_search_rankFusion from "../lib/search/rankFusion.js";
import type * as lib_search_reference from "../lib/search/reference.js";
import type * as lib_search_resolve from "../lib/search/resolve.js";
import type * as lib_translations from "../lib/translations.js";
import type * as lib_upsert from "../lib/upsert.js";
import type * as lib_writers from "../lib/writers.js";
import type * as passages from "../passages.js";
import type * as reader from "../reader.js";
import type * as related from "../related.js";
import type * as reports from "../reports.js";
import type * as rights from "../rights.js";
import type * as scriptures from "../scriptures.js";
import type * as search from "../search.js";
import type * as searchEvaluation from "../searchEvaluation.js";
import type * as searchFilters from "../searchFilters.js";
import type * as searchLimits from "../searchLimits.js";
import type * as searchMetrics from "../searchMetrics.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  adminEmbeddingActions: typeof adminEmbeddingActions;
  adminEmbeddings: typeof adminEmbeddings;
  compare: typeof compare;
  crons: typeof crons;
  crossReferences: typeof crossReferences;
  embeddingAdmin: typeof embeddingAdmin;
  embeddingCoverage: typeof embeddingCoverage;
  embeddingCutover: typeof embeddingCutover;
  embeddingJobs: typeof embeddingJobs;
  embeddingMigration: typeof embeddingMigration;
  embeddingSearch: typeof embeddingSearch;
  explore: typeof explore;
  fullImport: typeof fullImport;
  ingestion: typeof ingestion;
  "lib/admin": typeof lib_admin;
  "lib/chapters": typeof lib_chapters;
  "lib/counterparts": typeof lib_counterparts;
  "lib/embeddings/corpus": typeof lib_embeddings_corpus;
  "lib/embeddings/coverage": typeof lib_embeddings_coverage;
  "lib/embeddings/factory": typeof lib_embeddings_factory;
  "lib/embeddings/gates": typeof lib_embeddings_gates;
  "lib/embeddings/jobs": typeof lib_embeddings_jobs;
  "lib/embeddings/models": typeof lib_embeddings_models;
  "lib/embeddings/preprocess": typeof lib_embeddings_preprocess;
  "lib/embeddings/providers/openai": typeof lib_embeddings_providers_openai;
  "lib/embeddings/registry": typeof lib_embeddings_registry;
  "lib/embeddings/store": typeof lib_embeddings_store;
  "lib/embeddings/types": typeof lib_embeddings_types;
  "lib/embeddings/vectors": typeof lib_embeddings_vectors;
  "lib/explore": typeof lib_explore;
  "lib/fields": typeof lib_fields;
  "lib/http": typeof lib_http;
  "lib/importChapter": typeof lib_importChapter;
  "lib/importCrossReferences": typeof lib_importCrossReferences;
  "lib/ingest/allowlist": typeof lib_ingest_allowlist;
  "lib/ingest/books": typeof lib_ingest_books;
  "lib/ingest/crossReferences": typeof lib_ingest_crossReferences;
  "lib/ingest/datasets": typeof lib_ingest_datasets;
  "lib/ingest/hash": typeof lib_ingest_hash;
  "lib/ingest/parse": typeof lib_ingest_parse;
  "lib/ingest/source": typeof lib_ingest_source;
  "lib/ingest/versification": typeof lib_ingest_versification;
  "lib/links": typeof lib_links;
  "lib/passages/book": typeof lib_passages_book;
  "lib/passages/chunk": typeof lib_passages_chunk;
  "lib/passages/sync": typeof lib_passages_sync;
  "lib/related": typeof lib_related;
  "lib/require": typeof lib_require;
  "lib/retry": typeof lib_retry;
  "lib/search/books": typeof lib_search_books;
  "lib/search/corpus": typeof lib_search_corpus;
  "lib/search/deduplicate": typeof lib_search_deduplicate;
  "lib/search/errors": typeof lib_search_errors;
  "lib/search/evaluate": typeof lib_search_evaluate;
  "lib/search/evaluation": typeof lib_search_evaluation;
  "lib/search/filters": typeof lib_search_filters;
  "lib/search/gateway": typeof lib_search_gateway;
  "lib/search/hits": typeof lib_search_hits;
  "lib/search/limits": typeof lib_search_limits;
  "lib/search/metrics": typeof lib_search_metrics;
  "lib/search/query": typeof lib_search_query;
  "lib/search/querySet": typeof lib_search_querySet;
  "lib/search/rankFusion": typeof lib_search_rankFusion;
  "lib/search/reference": typeof lib_search_reference;
  "lib/search/resolve": typeof lib_search_resolve;
  "lib/translations": typeof lib_translations;
  "lib/upsert": typeof lib_upsert;
  "lib/writers": typeof lib_writers;
  passages: typeof passages;
  reader: typeof reader;
  related: typeof related;
  reports: typeof reports;
  rights: typeof rights;
  scriptures: typeof scriptures;
  search: typeof search;
  searchEvaluation: typeof searchEvaluation;
  searchFilters: typeof searchFilters;
  searchLimits: typeof searchLimits;
  searchMetrics: typeof searchMetrics;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  rateLimiter: import("@convex-dev/rate-limiter/_generated/component.js").ComponentApi<"rateLimiter">;
};
