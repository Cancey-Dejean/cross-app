/**
 * The translations that may be imported or shown. This mirrors
 * docs/decisions/0005-source-allowlist.md; change that record first.
 * A source that is not listed is not approved.
 */
export const API_ORIGIN = "https://bible.helloao.org";

const entries = [
  {
    code: "BSB",
    slug: "bsb",
    shortName: "BSB",
    name: "Berean Standard Bible",
    language: "eng",
    license: "Public domain (CC0 1.0)",
    licenseUrl: "https://berean.bible/",
    sourceUrl: "https://berean.bible/",
    // Wording approved 2026-11-29. The reader adds the retrieval date.
    attribution: "Berean Standard Bible (BSB). Public domain.",
    decision: "approved",
  },
  {
    code: "ENGWEBP",
    slug: "web",
    shortName: "WEB",
    name: "World English Bible",
    language: "eng",
    license: "Public domain",
    licenseUrl: "https://ebible.org/Scriptures/details.php?id=engwebp",
    sourceUrl: "https://worldenglish.bible/",
    attribution:
      "World English Bible (WEB). Public domain. “World English Bible” is a trademark of eBible.org.",
    decision: "approved",
  },
] as const;

export type ApprovedTranslation = (typeof entries)[number];

export const approvedTranslations: readonly ApprovedTranslation[] = entries;

/** Returns the entry for an approved translation code, or throws. */
export function requireApproved(code: string): ApprovedTranslation {
  const entry = entries.find((e) => e.code === code && e.decision === "approved");
  if (!entry) {
    throw new Error(
      `Translation "${code}" is not approved (docs/decisions/0005-source-allowlist.md)`,
    );
  }
  return entry;
}
