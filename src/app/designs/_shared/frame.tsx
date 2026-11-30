import Link from "next/link";
import { cn } from "@/lib/utils";
import { SkipLink } from "./skip-link";

const examples = [
  { id: "a", name: "A · Reading Room" },
  { id: "b", name: "B · Study Desk" },
  { id: "c", name: "C · Canon Atlas" },
  { id: "search", name: "Search (P0.4)" },
  { id: "explore", name: "Graph (P0.6)", path: "explore/MRK.7.19" },
  { id: "reader", name: "Reader (P0.5)", path: "bible/bsb/mark/7" },
  { id: "compare", name: "Compare (P0.5)", path: "compare/mark/7?verses=14-18&translations=bsb,kjv,web" },
] as const;

/** Review chrome around an example. It is not part of any design. */
export function Frame({
  current,
  children,
}: {
  current: "a" | "b" | "c" | "search" | "reader" | "compare" | "explore";
  children: React.ReactNode;
}) {
  return (
    <>
      <nav
        aria-label="Design examples"
        className="flex flex-wrap items-center gap-x-4 gap-y-1 bg-neutral-950 px-4 py-2 font-sans text-xs text-neutral-300"
      >
        <SkipLink />
        <Link href="/designs" className="underline-offset-4 hover:underline">
          All examples
        </Link>
        {examples.map((example) => (
          <Link
            key={example.id}
            href={`/designs/${"path" in example ? example.path : example.id}`}
            aria-current={example.id === current ? "page" : undefined}
            className={cn(
              "rounded px-2 py-1 hover:bg-neutral-800",
              example.id === current && "bg-white text-neutral-950 hover:bg-white",
            )}
          >
            {example.name}
          </Link>
        ))}
        <span className="text-neutral-400">
          Prototype: sample passages, no live search
        </span>
      </nav>
      {children}
    </>
  );
}

/** Shown when the typed question is not the one the sample passages belong to. */
export function NoSample({ query }: { query: string }) {
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-dashed border-border p-6">
      <p className="font-semibold">No sample results for “{query}”.</p>
      <p className="text-muted-foreground">
        This prototype only holds passages for questions about pork, pigs or swine.
      </p>
    </div>
  );
}
