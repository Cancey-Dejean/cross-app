# 0009: Search

Status: Accepted for P4.1, following plan section 8. Later Phase 4 work adds sections here.

## References and queries (P4.1)

- A query that is only a reference, such as `John 3:16`, `Jn 3:16-18`, `Rom 14`, `John 3:16–4:2` or `Jude 3`, is resolved directly, before any other search. A query with any other words, such as `John 3:16 love`, is text (`convex/lib/search/reference.ts`).
- Book names: each book's title, source code and slug, plus common abbreviations listed in `convex/lib/search/books.ts`. A leading ordinal may be a digit, a word or a Roman numeral (`1 John`, `First John`, `I John`, `1john`). Every name maps to one book; building the table fails if two books share one. A book name alone is not a reference.
- In a one-chapter book (Obadiah, Philemon, 2 John, 3 John, Jude), a single number is a verse: `Jude 3` is Jude 1:3.
- Ranges: verses (`John 3:16-18`), across chapters (`John 3:16–4:2`) and whole chapters (`Romans 14-15`). `Romans 14-15:3` is refused: a range that ends on a verse needs a starting verse. Any dash may separate a range, and `.` may separate chapter and verse.
- Resolution (`convex/lib/search/resolve.ts`) reads canonical verses. A verse resolves if any approved translation has it, so Mark 7:16 resolves with the WEB imported, though the BSB leaves it out. When a reference cannot resolve, the result says why: the book's chapter count, the chapter's verse count, that no translation has the verse, or that the passage is over 200 verses (Psalm 119 has 176).
- Queries are 2 to 200 characters, counted as characters a reader sees, and need a letter or a digit. Normalization changes only the form: Unicode form (NFKC), curly quotes and apostrophes, control characters and spacing. No word is dropped, so "not", "no", "never" and "without" stay (`convex/lib/search/query.ts`).
- Search is built for English. Other languages are neither detected nor refused.
- Not yet: the curated aliases in plan section 8 (pork, swine, pig) wait for the evaluation in P4.6 to show they help.
