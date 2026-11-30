/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as embeddingAdmin from "../embeddingAdmin.js";
import type * as fullImport from "../fullImport.js";
import type * as ingestion from "../ingestion.js";
import type * as lib_fields from "../lib/fields.js";
import type * as lib_importChapter from "../lib/importChapter.js";
import type * as lib_ingest_allowlist from "../lib/ingest/allowlist.js";
import type * as lib_ingest_books from "../lib/ingest/books.js";
import type * as lib_ingest_hash from "../lib/ingest/hash.js";
import type * as lib_ingest_parse from "../lib/ingest/parse.js";
import type * as lib_ingest_retry from "../lib/ingest/retry.js";
import type * as lib_ingest_source from "../lib/ingest/source.js";
import type * as lib_ingest_versification from "../lib/ingest/versification.js";
import type * as lib_require from "../lib/require.js";
import type * as lib_upsert from "../lib/upsert.js";
import type * as lib_writers from "../lib/writers.js";
import type * as reader from "../reader.js";
import type * as reports from "../reports.js";
import type * as rights from "../rights.js";
import type * as scriptures from "../scriptures.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  embeddingAdmin: typeof embeddingAdmin;
  fullImport: typeof fullImport;
  ingestion: typeof ingestion;
  "lib/fields": typeof lib_fields;
  "lib/importChapter": typeof lib_importChapter;
  "lib/ingest/allowlist": typeof lib_ingest_allowlist;
  "lib/ingest/books": typeof lib_ingest_books;
  "lib/ingest/hash": typeof lib_ingest_hash;
  "lib/ingest/parse": typeof lib_ingest_parse;
  "lib/ingest/retry": typeof lib_ingest_retry;
  "lib/ingest/source": typeof lib_ingest_source;
  "lib/ingest/versification": typeof lib_ingest_versification;
  "lib/require": typeof lib_require;
  "lib/upsert": typeof lib_upsert;
  "lib/writers": typeof lib_writers;
  reader: typeof reader;
  reports: typeof reports;
  rights: typeof rights;
  scriptures: typeof scriptures;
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

export declare const components: {};
