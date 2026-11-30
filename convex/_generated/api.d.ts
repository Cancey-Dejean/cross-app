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
import type * as lib_fields from "../lib/fields.js";
import type * as lib_require from "../lib/require.js";
import type * as lib_upsert from "../lib/upsert.js";
import type * as scriptures from "../scriptures.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  embeddingAdmin: typeof embeddingAdmin;
  "lib/fields": typeof lib_fields;
  "lib/require": typeof lib_require;
  "lib/upsert": typeof lib_upsert;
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
