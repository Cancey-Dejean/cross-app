// Without approved credit wording, no cross-reference link may be shown
// (ADR 0005). The dataset's entry is replaced by one with no `attribution`.
import { expect, test, vi } from "vitest";

import { api, internal } from "../../convex/_generated/api";
import { CROSS_REFERENCE_FIXTURES, crossReferenceFixture, loadedBackend } from "./fixtures";

vi.mock("../../convex/lib/ingest/datasets", async (original) => {
  const actual = await original<typeof import("../../convex/lib/ingest/datasets")>();
  return {
    ...actual,
    datasetCredit: () => null,
    mayShowCrossReferences: () => false,
  };
});

test("nothing is listed or linked without approved credit wording", async () => {
  const t = await loadedBackend();
  for (const name of CROSS_REFERENCE_FIXTURES) {
    await t.mutation(internal.crossReferences.chapter, crossReferenceFixture(name));
  }
  expect(await t.query(api.related.forPassage, { span: { start: "MRK.7.19", end: "MRK.7.19" } }))
    .toEqual({ status: "unavailable" });
  // Search answers only with the gateway secret `/api/search` sends (ADR 0015).
  const gateway = "test-gateway-secret-0123456789abcdef";
  vi.stubEnv("SEARCH_GATEWAY_SECRET", gateway);
  const result = await t.action(api.search.search, {
    query: "defile",
    filters: {},
    visitor: "00000000-0000-4000-8000-000000000003",
    gateway,
  });
  vi.unstubAllEnvs();
  expect(result).toMatchObject({ kind: "results", linked: [], linkedCredit: null });
  expect(await t.query(api.explore.graph, { verseKey: "MRK.7.19" })).toEqual({ status: "unavailable" });
  expect(await t.query(api.explore.origin, { verseKey: "MRK.7.19" })).toBeNull();
});
