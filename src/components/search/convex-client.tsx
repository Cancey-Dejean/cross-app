"use client";

import { ConvexProvider, ConvexReactClient } from "convex/react";
import type { ReactNode } from "react";

let client: ConvexReactClient | undefined;

/** One client per page, made on first use in the browser. */
function browserClient() {
  client ??= new ConvexReactClient(process.env.NEXT_PUBLIC_CONVEX_URL!);
  return client;
}

/** Lets the parts below talk to Convex. Render it in the browser only. */
export function ConvexClientProvider({ children }: { children: ReactNode }) {
  return <ConvexProvider client={browserClient()}>{children}</ConvexProvider>;
}
