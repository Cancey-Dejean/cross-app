/**
 * Made-up chapters for source shapes the committed fixtures do not have. None of
 * the words are scripture.
 */
type Part = string | Record<string, unknown>;

export const note = (noteId: number, verse: number) => ({
  noteId,
  caller: "+",
  text: `Made-up note ${noteId}.`,
  reference: { chapter: 1, verse },
});

export const verseBlock = (number: number, ...content: Part[]) => ({
  type: "verse",
  number,
  content,
});

export function syntheticChapter(
  content: { type: string; number?: number; content?: Part[] }[],
  footnotes: ReturnType<typeof note>[] = [],
) {
  return {
    translation: { id: "BSB", licenseUrl: "https://berean.bible/" },
    book: { id: "PSA", order: 19, commonName: "Made-up book" },
    chapter: { number: 1, content, footnotes },
    numberOfVerses: content.filter((block) => block.type === "verse").length,
  };
}

export function syntheticInput(payload: ReturnType<typeof syntheticChapter>) {
  return {
    translationCode: "BSB",
    payload: JSON.stringify(payload),
    sourceUrl: "https://example.invalid/synthetic",
    retrievedAt: 0,
  };
}
