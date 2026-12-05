/**
 * Sign-in for `/admin` only (ADR 0014). Visitors to the reader, search and
 * compare pages never reach Clerk. A signed-out visitor to an admin page is
 * sent to `/admin/sign-in`; the sign-in and sign-up pages themselves stay
 * open. Signing in proves who someone is; whether they are an administrator
 * is checked by Convex on every call (`convex/lib/admin.ts`).
 *
 * Without both Clerk keys this passes requests through and the admin pages
 * say sign-in is not set up. It never starts Clerk's keyless mode, which
 * would create a temporary Clerk application.
 */
import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

import { ADMIN_SIGN_IN_URL, ADMIN_SIGN_UP_URL } from "@/components/admin/admin-routes";

const clerkConfigured = Boolean(
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY,
);

/**
 * The sign-in and sign-up pages, and Clerk's own requests under them. A plain
 * path check: Clerk has deprecated `createRouteMatcher`, and the data is
 * protected by Convex whatever this decides.
 */
function isSignInOrUp(pathname: string): boolean {
  return [ADMIN_SIGN_IN_URL, ADMIN_SIGN_UP_URL].some(
    (page) => pathname === page || pathname.startsWith(`${page}/`),
  );
}

export default clerkConfigured
  ? clerkMiddleware(
      async (auth, request) => {
        if (!isSignInOrUp(request.nextUrl.pathname)) await auth.protect();
      },
      { signInUrl: ADMIN_SIGN_IN_URL, signUpUrl: ADMIN_SIGN_UP_URL },
    )
  : () => NextResponse.next();

export const config = {
  matcher: ["/admin", "/admin/:path*"],
};
