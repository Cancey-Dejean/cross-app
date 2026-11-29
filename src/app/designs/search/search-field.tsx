"use client";

import { Search } from "lucide-react";
import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { href, type Params } from "./state";

export function SearchField({
  params,
  size = "bar",
  className,
}: {
  params: Params;
  /** "hero" on the landing page, "bar" above results. */
  size?: "hero" | "bar";
  className?: string;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(params.q ?? "");
  const [error, setError] = useState("");

  return (
    <form
      role="search"
      noValidate
      className={cn("flex flex-col gap-1.5", className)}
      onSubmit={(event) => {
        event.preventDefault();
        const query = value.trim();
        if (query.length < 2) {
          setError("Enter at least 2 characters: a question, topic or reference.");
          input.current?.focus();
          return;
        }
        // A new search drops filters and selection.
        window.location.hash = href({ q: query, demo: params.demo });
      }}
    >
      <div
        className={cn(
          "flex items-center gap-2 rounded-lg border border-input bg-card p-1 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring",
          error && "border-destructive",
        )}
      >
        <label htmlFor={id} className="sr-only">
          Ask a question, or enter a topic or reference
        </label>
        <input
          ref={input}
          id={id}
          name="q"
          type="search"
          enterKeyHint="search"
          maxLength={200}
          autoComplete="off"
          value={value}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(event) => {
            setValue(event.target.value);
            setError("");
          }}
          placeholder="Question or reference…"
          className={cn(
            "min-w-0 flex-1 bg-transparent px-3 text-base text-card-foreground outline-none placeholder:text-muted-foreground",
            size === "hero" ? "h-12 sm:text-lg" : "h-10",
          )}
        />
        <Button type="submit" size="lg" className={cn("h-11 px-4", size === "bar" && "lg:h-9")}>
          <Search data-icon="inline-start" aria-hidden />
          Search
        </Button>
      </div>
      {error && (
        <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}
