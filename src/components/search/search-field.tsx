"use client";

import { cva } from "class-variance-authority";
import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { searchHref } from "@/lib/search-url";

import { checkQuery, QUERY_LIMITS } from "../../../convex/lib/search/query";

// The box around the input: outlined on focus, red after an error.
const boxVariants = cva(
  "flex items-center gap-2 rounded-lg border border-input bg-card p-1 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring",
  { variants: { invalid: { true: "border-destructive" } } },
);

// Taller on the landing page.
const inputVariants = cva(
  "min-w-0 flex-1 bg-transparent px-3 text-base text-card-foreground outline-none placeholder:text-muted-foreground",
  { variants: { size: { hero: "h-12 sm:text-lg", bar: "h-10" } } },
);

const buttonVariants = cva("h-11 px-4", { variants: { size: { hero: "", bar: "lg:h-9" } } });

/** The search box. A new search starts without filters or an open passage. */
export function SearchField({
  initialQuery = "",
  size = "bar",
  className,
}: {
  /** The query already searched, shown in the box. */
  initialQuery?: string;
  /** `hero` on the landing page, `bar` above results. */
  size?: "hero" | "bar";
  className?: string;
}) {
  const id = useId();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(initialQuery);
  const [error, setError] = useState("");

  return (
    <form
      role="search"
      noValidate
      className={cn("flex flex-col gap-1.5", className)}
      onSubmit={(event) => {
        event.preventDefault();
        const check = checkQuery(value);
        if (!check.ok) {
          setError(check.message);
          input.current?.focus();
          return;
        }
        router.push(searchHref({ q: check.text }));
      }}
    >
      <div className={boxVariants({ invalid: Boolean(error) })}>
        <label htmlFor={id} className="sr-only">
          Ask a question, or enter a topic or reference
        </label>
        <input
          ref={input}
          id={id}
          name="q"
          type="search"
          enterKeyHint="search"
          maxLength={QUERY_LIMITS.maxLength}
          autoComplete="off"
          value={value}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(event) => {
            setValue(event.target.value);
            setError("");
          }}
          placeholder="Question or reference…"
          className={inputVariants({ size })}
        />
        <Button type="submit" size="lg" className={buttonVariants({ size })}>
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
