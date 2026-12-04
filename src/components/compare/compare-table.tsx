import type { CSSProperties } from "react";

import { CompareCell } from "./compare-cell";
import type { CompareData, Range } from "./compare-state";

// From 1024px, one equal column per translation. `--columns` sets the count.
const columns = "grid flex-1 gap-px bg-border lg:grid-cols-(--columns)";

/**
 * One row per canonical verse. From 1024px the translations are columns with
 * pinned names; below that, each verse's translations stack and are labeled.
 */
export function CompareTable({
  data,
  range,
  chosen,
}: {
  data: CompareData;
  range: Range;
  /** Slugs of the translations shown, in column order. */
  chosen: string[];
}) {
  const shown = data.translations.flatMap((t, index) =>
    chosen.includes(t.slug) ? [{ translation: t, index }] : [],
  );
  const rows = data.rows.filter((r) => r.number >= range.from && r.number <= range.to);
  const style = { "--columns": `repeat(${shown.length}, minmax(0, 1fr))` } as CSSProperties;

  return (
    <div style={style}>
      {/* Pinned names for sighted readers; each cell names its translation for everyone else. */}
      <div
        aria-hidden
        className={`sticky top-0 z-10 hidden border border-border lg:ml-14 lg:grid ${columns}`}
      >
        {shown.map(({ translation }) => (
          <p key={translation.slug} className="bg-card px-4 py-2 text-sm font-semibold">
            {translation.name}{" "}
            <span className="font-normal text-muted-foreground">{translation.shortName}</span>
          </p>
        ))}
      </div>
      <ol className="flex flex-col">
        {rows.map((row) => (
          <li
            key={row.number}
            id={`verse-${row.number}`}
            // Below 1024px each verse is a card; from 1024px a table row.
            className="scroll-mt-14 border-b border-border py-3 lg:flex lg:py-0"
          >
            <h2 className="pb-2 text-sm font-semibold lg:w-14 lg:shrink-0 lg:pt-4">
              <span className="lg:sr-only">Verse </span>
              {row.number}
            </h2>
            <div
              className={`overflow-hidden rounded-lg border border-border lg:rounded-none lg:border-y-0 ${columns}`}
            >
              {shown.map(({ translation, index }) => (
                <CompareCell
                  key={translation.slug}
                  data={data}
                  number={row.number}
                  cell={row.cells[index]}
                  translation={translation}
                />
              ))}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
