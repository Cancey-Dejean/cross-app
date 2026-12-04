/**
 * The cross-reference datasets that may be imported. This mirrors
 * docs/decisions/0005-source-allowlist.md; change that record first.
 * A dataset that is not listed is not approved.
 */
const entries = [
  {
    id: "open-cross-ref",
    name: "Bible Cross References",
    creator: "OpenBible.info",
    website: "https://www.openbible.info/labs/cross-references/",
    license: "CC BY 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
    /**
     * The API's change notice, which CC BY 4.0 asks us to keep. A payload with
     * another notice is rejected until the terms are reviewed again.
     */
    licenseNotes:
      "Changes were made to the data to fit the Free Use Bible API format.",
    decision: "approved",
    /** ADR 0005: the approval does not cover embedding this dataset. */
    embeddings: false,
    // No credit wording is approved yet (checklist, unresolved issues), so
    // there is no `attribution`. Nothing may show these links until there is.
  },
] as const;

export type ApprovedDataset = (typeof entries)[number];

export const CROSS_REFERENCE_DATASET = "open-cross-ref";

/** Returns the entry for an approved dataset, or throws. */
export function requireApprovedDataset(id: string): ApprovedDataset {
  const entry = entries.find((e) => e.id === id && e.decision === "approved");
  if (!entry) {
    throw new Error(
      `Dataset "${id}" is not approved (docs/decisions/0005-source-allowlist.md)`,
    );
  }
  return entry;
}
