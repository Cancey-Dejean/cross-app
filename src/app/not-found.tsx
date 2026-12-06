import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Page not found · Cross App" };

/**
 * Unknown addresses and `notFound()` from any page. Next.js marks it `noindex`.
 * It is sent with every page, so it stays a Server Component with plain links.
 */
export default function NotFound() {
  return (
    <div className="flex flex-1 flex-col bg-card">
      <header className="border-b border-border px-4 py-1">
        <Link href="/" className="inline-flex min-h-11 items-center font-bold">
          Cross App
        </Link>
      </header>
      <main className="mx-auto flex w-full max-w-2xl flex-col items-start gap-3 px-5 py-10">
        <h1 className="text-3xl font-bold">Page not found</h1>
        <p className="text-muted-foreground">This page could not be found.</p>
        <p>
          Check the address, or{" "}
          <Link href="/" className="font-medium underline underline-offset-4">
            search the Bible
          </Link>
          .
        </p>
      </main>
    </div>
  );
}
