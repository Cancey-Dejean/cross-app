/**
 * Where the admin pages send people (ADR 0014). Clerk's sign-in and sign-up
 * live under `/admin`, so Clerk never loads on the public pages. These are set
 * in code, for the proxy and `ClerkProvider`, so no environment can disagree.
 */
export const ADMIN_HOME_URL = "/admin/embeddings";
export const ADMIN_SIGN_IN_URL = "/admin/sign-in";
export const ADMIN_SIGN_UP_URL = "/admin/sign-up";
