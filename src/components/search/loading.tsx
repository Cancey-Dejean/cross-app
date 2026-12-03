import { Skeleton } from "@/components/ui/skeleton";

/** Placeholders shaped like result rows. Still when motion is reduced. */
export function LoadingRows() {
  return (
    <div aria-hidden className="flex flex-col">
      {[0, 1, 2, 3].map((row) => (
        <div key={row} className="flex flex-col gap-3 border-b border-border p-4">
          <Skeleton className="h-5 w-2/5 bg-border motion-reduce:animate-none" />
          <Skeleton className="h-4 w-full bg-border motion-reduce:animate-none" />
          <Skeleton className="h-4 w-11/12 bg-border motion-reduce:animate-none" />
          <Skeleton className="h-4 w-3/4 bg-border motion-reduce:animate-none" />
        </div>
      ))}
    </div>
  );
}

/** Placeholders shaped like a chapter heading and its lines. */
export function LoadingPane() {
  return (
    <div aria-hidden className="mx-auto flex w-full max-w-2xl flex-col gap-4">
      <Skeleton className="h-8 w-1/3 motion-reduce:animate-none" />
      <Skeleton className="mb-4 h-4 w-1/2 motion-reduce:animate-none" />
      {Array.from({ length: 9 }, (_, line) => (
        <Skeleton key={line} className="h-5 w-full motion-reduce:animate-none" />
      ))}
    </div>
  );
}
