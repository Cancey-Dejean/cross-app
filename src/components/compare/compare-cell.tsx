import { ownReference, type CompareCell as Cell, type CompareData } from "./compare-state";

/** One translation's text of one verse, or a note saying why there is none. */
export function CompareCell({
  data,
  number,
  cell,
  translation,
}: {
  data: CompareData;
  /** The row's canonical verse number. */
  number: number;
  cell: Cell;
  translation: CompareData["translations"][number];
}) {
  const own = ownReference(data, number, cell);
  return (
    <div className="min-w-0 bg-card px-4 py-3">
      {/* Wide screens name the columns once, above the rows. */}
      <h3 className="mb-1 text-xs font-semibold text-muted-foreground lg:sr-only">
        {translation.shortName}
      </h3>
      {cell.kind === "text" ? (
        <>
          {own && (
            <p className="mb-1 text-xs text-muted-foreground">
              {own} in the {translation.shortName}
            </p>
          )}
          <p className="font-scripture text-lg leading-8 text-pretty break-words">{cell.text}</p>
        </>
      ) : (
        // A dashed box, so a gap never reads as an empty verse.
        <p className="rounded-md border border-dashed border-input bg-muted p-3 text-sm font-semibold">
          {cell.kind === "missing"
            ? `${data.book.title} ${data.chapter}:${number} is not in the ${translation.shortName}`
            : `In the ${translation.shortName}, this is part of verse ${cell.in}`}
        </p>
      )}
    </div>
  );
}
