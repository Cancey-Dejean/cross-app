import Link from "next/link";
import { Suspense } from "react";

import { FeaturedPassage } from "@/components/search/featured-passage";
import { SearchField } from "@/components/search/search-field";
import { EXAMPLE_QUESTION } from "@/components/search/search-notices";
import { searchHref } from "@/lib/search-url";

const EXAMPLES = [EXAMPLE_QUESTION, "swine", "Acts 10:9-16"];

export default function Home() {
  return (
    <main className="mx-auto grid w-full max-w-6xl items-center gap-10 px-5 py-10 lg:grid-cols-[1.1fr_1fr] lg:gap-12 lg:py-[10vh]">
      <div className="flex min-w-0 flex-col gap-6">
        <p className="font-bold">Cross App</p>
        <h1 className="text-4xl font-bold tracking-tight text-balance sm:text-6xl">
          Ask a question. Read the passage.
        </h1>
        <SearchField size="hero" />
        <div className="flex flex-col gap-1">
          <h2 className="text-sm font-semibold text-muted-foreground">Try one</h2>
          <ul className="flex flex-col">
            {EXAMPLES.map((example) => (
              <li key={example}>
                <Link
                  href={searchHref({ q: example })}
                  className="inline-flex min-h-11 items-center text-sm underline underline-offset-4 lg:min-h-8"
                >
                  {example}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <p className="max-w-prose text-sm text-muted-foreground">
          Results are passages of Scripture, shown as written. No generated answers. Questions and
          topics are sent to OpenAI to find passages by meaning.
        </p>
      </div>
      <Suspense fallback={null}>
        <FeaturedPassage />
      </Suspense>
    </main>
  );
}
