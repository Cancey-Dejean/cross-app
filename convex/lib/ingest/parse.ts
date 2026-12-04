/**
 * Validates and parses one source chapter. The source is untrusted. Any shape
 * this parser has not seen is rejected, so nothing is silently dropped.
 *
 * Headings, subtitles and footnotes are kept apart from verse text.
 */
import { findBook } from "./books";

/** Bump when the parsed output changes, so a re-import rewrites chapters. */
export const PARSER_VERSION = "1";

export type Segment =
  | {
      type: "text";
      text: string;
      poem?: number;
      wordsOfJesus?: boolean;
      /** A title the source prints inside a verse. Not part of the verse text. */
      descriptive?: boolean;
    }
  | { type: "lineBreak"; paragraph?: string }
  | { type: "footnote"; noteId: number }
  /** A heading the source prints inside a verse. Not part of the verse text. */
  | { type: "heading"; text: string };

export type Block =
  | { type: "heading"; text: string }
  /** `noteIds`: footnotes the source puts on the title. */
  | { type: "subtitle"; text: string; noteIds?: number[] }
  | { type: "lineBreak"; paragraph?: string }
  | { type: "verse"; sourceReference: string };

export type ParsedChapter = {
  translationCode: string;
  licenseUrl: string;
  bookKey: string;
  bookName: string;
  chapter: number;
  verses: {
    number: number;
    sourceReference: string;
    text: string;
    segments: Segment[];
  }[];
  blocks: Block[];
  footnotes: { noteId: number; caller: string; text: string; verse: number }[];
  /**
   * Numbered verses the source gives only a footnote. They have no verse text.
   * Left out when there are none, so other chapters' hashes do not change.
   */
  wordlessVerses?: { sourceReference: string; noteIds: number[] }[];
};

export class PayloadError extends Error {
  constructor(message: string) {
    super(`Invalid source payload: ${message}`);
    this.name = "PayloadError";
  }
}

export type Json = Record<string, unknown>;

function fail(message: string): never {
  throw new PayloadError(message);
}

export function object(value: unknown, path: string): Json {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    fail(`${path} is not an object`);
  }
  return value as Json;
}

export function list(value: unknown, path: string): unknown[] {
  if (!Array.isArray(value)) fail(`${path} is not a list`);
  return value;
}

export function text(value: unknown, path: string): string {
  if (typeof value !== "string" || !value.trim()) fail(`${path} is not text`);
  return value;
}

export function positive(value: unknown, path: string): number {
  if (!Number.isInteger(value) || (value as number) < 1) {
    fail(`${path} is not a positive whole number`);
  }
  return value as number;
}

export function onlyKeys(value: Json, allowed: string[], path: string) {
  const extra = Object.keys(value).filter((key) => !allowed.includes(key));
  if (extra.length) fail(`${path} has unknown field(s): ${extra.join(", ")}`);
}

function optionalFlag(value: unknown, path: string) {
  if (value !== undefined && typeof value !== "boolean") {
    fail(`${path} is not true or false`);
  }
  return value as boolean | undefined;
}

function lineBreak(paragraph: unknown, path: string) {
  return {
    type: "lineBreak" as const,
    ...(paragraph === undefined ? {} : { paragraph: text(paragraph, path) }),
  };
}

function segment(part: unknown, path: string): Segment {
  if (typeof part === "string") {
    return { type: "text", text: text(part, path) };
  }
  const value = object(part, path);
  if ("noteId" in value) {
    onlyKeys(value, ["noteId"], path);
    if (!Number.isInteger(value.noteId)) fail(`${path}.noteId is not a number`);
    return { type: "footnote", noteId: value.noteId as number };
  }
  if ("lineBreak" in value) {
    onlyKeys(value, ["lineBreak", "paragraph"], path);
    if (value.lineBreak !== true) fail(`${path}.lineBreak is not true`);
    return lineBreak(value.paragraph, `${path}.paragraph`);
  }
  if ("heading" in value) {
    onlyKeys(value, ["heading"], path);
    return { type: "heading", text: text(value.heading, `${path}.heading`) };
  }
  onlyKeys(value, ["text", "poem", "wordsOfJesus", "descriptive"], path);
  const wordsOfJesus = optionalFlag(value.wordsOfJesus, `${path}.wordsOfJesus`);
  const descriptive = optionalFlag(value.descriptive, `${path}.descriptive`);
  return {
    type: "text",
    text: text(value.text, `${path}.text`),
    ...(value.poem === undefined
      ? {}
      : { poem: positive(value.poem, `${path}.poem`) }),
    ...(wordsOfJesus === undefined ? {} : { wordsOfJesus }),
    ...(descriptive === undefined ? {} : { descriptive }),
  };
}

// Joining source parts must not add a space inside punctuation.
const CLOSES = /^[”’)\]},.;:!?]/;
const OPENS = /[“‘([{—]$/;

export function joinParts(parts: string[]) {
  return parts
    .reduce((joined, part) => {
      if (!joined) return part;
      const tight = CLOSES.test(part) || OPENS.test(joined);
      return `${joined}${tight ? "" : " "}${part}`;
    }, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** The verse's own words: no footnote markers or titles. */
export function verseTextOf(segments: Segment[]) {
  return joinParts(
    segments.flatMap((s) =>
      s.type === "text" && !s.descriptive ? [s.text] : [],
    ),
  );
}

/** Heading contents have only been seen as plain strings. */
function titleText(content: unknown, path: string) {
  return joinParts(
    list(content, path).map((part, i) => text(part, `${path}[${i}]`)),
  );
}

/** A subtitle may also refer to footnotes. */
function subtitleBlock(content: unknown, path: string): Block {
  const words: unknown[] = [];
  const noteIds: number[] = [];
  list(content, path).forEach((part, i) => {
    if (typeof part === "object" && part !== null && "noteId" in part) {
      onlyKeys(part as Json, ["noteId"], `${path}[${i}]`);
      const { noteId } = part as Json;
      if (!Number.isInteger(noteId)) fail(`${path}[${i}].noteId is not a number`);
      noteIds.push(noteId as number);
    } else words.push(part);
  });
  if (noteIds.length && !words.length) fail(`${path} has no words`);
  return {
    type: "subtitle",
    text: titleText(words, path),
    ...(noteIds.length ? { noteIds } : {}),
  };
}

export function parseChapter(payload: unknown): ParsedChapter {
  const root = object(payload, "payload");
  const translation = object(root.translation, "translation");
  const book = object(root.book, "book");
  const chapter = object(root.chapter, "chapter");

  const bookKey = text(book.id, "book.id");
  const known = findBook(bookKey);
  if (!known) fail(`book "${bookKey}" is not in the supported canon`);
  if (book.order !== known.order) {
    fail(`book "${bookKey}" has order ${book.order}, expected ${known.order}`);
  }

  const number = positive(chapter.number, "chapter.number");
  const verses: ParsedChapter["verses"] = [];
  const blocks: Block[] = [];
  const wordless: NonNullable<ParsedChapter["wordlessVerses"]> = [];
  const titleNoteIds = new Set<number>();
  let previousVerse = 0;

  list(chapter.content, "chapter.content").forEach((raw, i) => {
    const path = `chapter.content[${i}]`;
    const block = object(raw, path);
    switch (block.type) {
      case "heading":
        onlyKeys(block, ["type", "content"], path);
        blocks.push({
          type: "heading",
          text: titleText(block.content, `${path}.content`),
        });
        break;
      case "hebrew_subtitle": {
        onlyKeys(block, ["type", "content"], path);
        const title = subtitleBlock(block.content, `${path}.content`);
        if (title.type === "subtitle") {
          for (const noteId of title.noteIds ?? []) titleNoteIds.add(noteId);
        }
        blocks.push(title);
        break;
      }
      case "line_break":
        onlyKeys(block, ["type", "paragraph"], path);
        blocks.push(lineBreak(block.paragraph, `${path}.paragraph`));
        break;
      case "verse": {
        onlyKeys(block, ["type", "number", "content"], path);
        const verse = positive(block.number, `${path}.number`);
        if (verse <= previousVerse) {
          fail(`verse ${verse} is repeated or out of order`);
        }
        previousVerse = verse;
        const segments = list(block.content, `${path}.content`).map((part, j) =>
          segment(part, `${path}.content[${j}]`),
        );
        const sourceReference = `${bookKey}.${number}.${verse}`;
        const words = verseTextOf(segments);
        if (!words) {
          // Allowed only when there is nothing here but footnote references.
          const noteIds = segments.flatMap((s) =>
            s.type === "footnote" ? [s.noteId] : [],
          );
          if (!noteIds.length || noteIds.length !== segments.length) {
            fail(`${sourceReference} has no verse text`);
          }
          wordless.push({ sourceReference, noteIds });
          break;
        }
        verses.push({ number: verse, sourceReference, text: words, segments });
        blocks.push({ type: "verse", sourceReference });
        break;
      }
      default:
        fail(`${path} has unknown type "${String(block.type)}"`);
    }
  });

  if (!verses.length) fail("the chapter has no verses");
  // The source's count includes verses that are only a footnote.
  const counted = verses.length + wordless.length;
  if (root.numberOfVerses !== counted) {
    fail(
      `numberOfVerses is ${root.numberOfVerses}, but ${counted} verses were found`,
    );
  }

  const footnotes = list(chapter.footnotes, "chapter.footnotes").map((raw, i) => {
    const path = `chapter.footnotes[${i}]`;
    const note = object(raw, path);
    onlyKeys(note, ["noteId", "caller", "text", "reference"], path);
    if (!Number.isInteger(note.noteId)) fail(`${path}.noteId is not a number`);
    const reference = object(note.reference, `${path}.reference`);
    // The source numbers a footnote on a title as verse 0.
    const onTitle =
      reference.verse === 0 && titleNoteIds.has(note.noteId as number);
    return {
      noteId: note.noteId as number,
      caller: typeof note.caller === "string" ? note.caller : "",
      text: text(note.text, `${path}.text`),
      verse: onTitle ? 0 : positive(reference.verse, `${path}.reference.verse`),
    };
  });

  const noteIds = new Set(footnotes.map((note) => note.noteId));
  const references = [
    ...verses.map((verse) => ({
      from: verse.sourceReference,
      noteIds: verse.segments.flatMap((s) =>
        s.type === "footnote" ? [s.noteId] : [],
      ),
    })),
    ...wordless.map((v) => ({ from: v.sourceReference, noteIds: v.noteIds })),
    { from: "a title", noteIds: [...titleNoteIds] },
  ];
  for (const reference of references) {
    for (const noteId of reference.noteIds) {
      if (!noteIds.has(noteId)) {
        fail(`${reference.from} refers to missing footnote ${noteId}`);
      }
    }
  }

  return {
    translationCode: text(translation.id, "translation.id"),
    licenseUrl: text(translation.licenseUrl, "translation.licenseUrl"),
    bookKey,
    bookName: text(book.commonName, "book.commonName"),
    chapter: number,
    verses,
    blocks,
    footnotes,
    ...(wordless.length ? { wordlessVerses: wordless } : {}),
  };
}
