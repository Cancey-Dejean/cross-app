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
    /**
     * The credit wording the owner approved on 2026-12-04 (ADR 0005). Pages
     * follow it with "Retrieved through the Free Use Bible API on [date]."
     * Without it, nothing may show these links.
     */
    attribution:
      "Cross-references: Bible Cross References by OpenBible.info, CC BY 4.0. Changes were made to the data to fit the Free Use Bible API format.",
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

/** What a page needs to credit a dataset, and to link its name and license. */
export type DatasetCredit = {
  /** The approved wording, shown exactly. */
  text: string;
  /** Linked to `website` where it appears in `text`. */
  name: string;
  website: string;
  /** Linked to `licenseUrl` where it appears in `text`. */
  license: string;
  licenseUrl: string;
};

/**
 * The approved credit for a dataset, or `null` when none is approved: then
 * none of its links may be shown.
 */
export function datasetCredit(id: string): DatasetCredit | null {
  const entry: ApprovedDataset & { attribution?: string } = requireApprovedDataset(id);
  if (!entry.attribution) return null;
  return {
    text: entry.attribution,
    name: entry.name,
    website: entry.website,
    license: entry.license,
    licenseUrl: entry.licenseUrl,
  };
}

/**
 * Whether cross-reference links may be shown at all. Light enough for the
 * browser to import.
 */
export const mayShowCrossReferences = () => datasetCredit(CROSS_REFERENCE_DATASET) !== null;
