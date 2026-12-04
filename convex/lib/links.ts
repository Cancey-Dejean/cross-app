/** Addresses of app pages that server results link to. */

/** The chapter reader, at a verse if one is given. */
export function chapterHref(
  translation: string,
  book: string,
  chapter: number,
  verse?: number | null,
) {
  return `/bible/${translation}/${book}/${chapter}${verse ? `#verse-${verse}` : ""}`;
}

/** Canonical verse numbers to compare. `to: null` runs past the chapter's end. */
export type CompareRange = { from: number; to?: number | null };

/**
 * The comparison of a canonical chapter. A range is kept in the address; one
 * that runs past the chapter compares the whole chapter from its first verse.
 * Without `translations`, every translation that has the chapter is shown.
 */
export function compareHref(
  book: string,
  chapter: number,
  range?: CompareRange | null,
  translations?: readonly string[],
) {
  const params = new URLSearchParams();
  if (range && range.to !== null) {
    const to = range.to ?? range.from;
    params.set("verses", to > range.from ? `${range.from}-${to}` : `${range.from}`);
  }
  if (translations?.length) params.set("translations", translations.join(","));
  const query = params.toString().replaceAll("%2C", ",");
  const anchor = range?.to === null ? `#verse-${range.from}` : "";
  return `/compare/${book}/${chapter}${query ? `?${query}` : ""}${anchor}`;
}

/** The cross-reference graph from one canonical verse, such as `MRK.7.19`. */
export function exploreHref(verseKey: string) {
  return `/explore/${verseKey}`;
}
