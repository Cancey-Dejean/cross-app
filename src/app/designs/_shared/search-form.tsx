"use client";

import { Search } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { exampleQuestion } from "./scripture";
import { resultsHref } from "./use-flow";

export function SearchForm({
  initial = "",
  size = "bar",
  className,
}: {
  initial?: string;
  /** "hero" is the landing field; "bar" is the compact one above results. */
  size?: "hero" | "bar";
  className?: string;
}) {
  const id = useId();
  const [value, setValue] = useState(initial);
  return (
    <form
      role="search"
      className={cn(
        "flex items-center gap-2 rounded-lg border border-input bg-card p-1.5 focus-within:ring-2 focus-within:ring-ring",
        className,
      )}
      onSubmit={(event) => {
        event.preventDefault();
        if (value.trim()) window.location.hash = resultsHref(value.trim());
      }}
    >
      <label htmlFor={id} className="sr-only">
        Ask a question, or enter a topic or reference
      </label>
      <input
        id={id}
        name="q"
        type="search"
        required
        maxLength={200}
        autoComplete="off"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder={`${exampleQuestion.replace("?", "")}…`}
        className={cn(
          "min-w-0 flex-1 bg-transparent px-3 text-card-foreground outline-none placeholder:text-muted-foreground",
          size === "hero" ? "h-12 text-lg" : "h-9 text-base",
        )}
      />
      <Button type="submit" size="lg" className={cn(size === "hero" && "h-11 px-5")}>
        <Search data-icon="inline-start" aria-hidden />
        Search
      </Button>
    </form>
  );
}
