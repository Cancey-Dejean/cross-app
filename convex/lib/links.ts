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
