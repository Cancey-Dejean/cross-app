"use client";

import { useAuth } from "@clerk/nextjs";
import { ConvexReactClient } from "convex/react";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import type { ReactNode } from "react";

let client: ConvexReactClient | undefined;

/** One client per page, made on first use in the browser. */
function browserClient() {
  client ??= new ConvexReactClient(process.env.NEXT_PUBLIC_CONVEX_URL!);
  return client;
}

/**
 * Convex for the admin pages, carrying the Clerk sign-in so that Convex can
 * check who is calling. The public pages use `ConvexClientProvider`, which
 * sends no sign-in.
 */
export function AdminConvexProvider({ children }: { children: ReactNode }) {
  return (
    <ConvexProviderWithClerk client={browserClient()} useAuth={useAuth}>
      {children}
    </ConvexProviderWithClerk>
  );
}
