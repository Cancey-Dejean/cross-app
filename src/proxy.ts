/**
 * Two jobs, on separate paths.
 *
 * Sign-in for `/admin` only (ADR 0014). Visitors to the reader, search and
 * compare pages never reach Clerk. A signed-out visitor to an admin page is
 * sent to `/admin/sign-in`; the sign-in and sign-up pages themselves stay
 * open. Signing in proves who someone is; whether they are an administrator
 * is checked by Convex on every call (`convex/lib/admin.ts`).
 *
 * Without both Clerk keys admin requests pass through and the admin pages
 * say sign-in is not set up. It never starts Clerk's keyless mode, which
 * would create a temporary Clerk application.
 *
 * A real 404 for reader, compare and explore addresses that cannot exist,
 * such as an unknown book or a chapter past the book's end. Their pages
 * stream, so they cannot change the status themselves (`src/lib/known-address.ts`).
 */
import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";

import { ADMIN_SIGN_IN_URL, ADMIN_SIGN_UP_URL } from "@/components/admin/admin-routes";
import { isKnownAddress } from "@/lib/known-address";

const clerkConfigured = Boolean(
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY,
);

/**
 * A path no page matches, so Next.js renders the app's not-found page with
 * status 404. The visitor's address stays in the browser.
 */
const NOT_FOUND_PATH = "/_unknown-address";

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

const admin = clerkConfigured
  ? clerkMiddleware(
      async (auth, request) => {
        if (!isSignInOrUp(request.nextUrl.pathname)) await auth.protect();
      },
      { signInUrl: ADMIN_SIGN_IN_URL, signUpUrl: ADMIN_SIGN_UP_URL },
    )
  : null;

export default function proxy(request: NextRequest, event: NextFetchEvent) {
  const { pathname } = request.nextUrl;
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    return admin ? admin(request, event) : NextResponse.next();
  }
  if (!isKnownAddress(pathname)) {
    return NextResponse.rewrite(new URL(NOT_FOUND_PATH, request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/admin", "/admin/:path*", "/bible/:path*", "/compare/:path*", "/explore/:path*"],
};
