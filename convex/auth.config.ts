/**
 * Who may sign in to Convex: Clerk, for the embeddings dashboard only (ADR
 * 0014). Set `CLERK_JWT_ISSUER_DOMAIN` on the deployment to the Clerk
 * application's Frontend API URL. Without it no sign-in is accepted, so every
 * admin function answers "signed out"; the public reader and search need no
 * sign-in and are unaffected.
 */
import type { AuthConfig } from "convex/server";

/**
 * The issuer, or `undefined` when it is not set. Convex refuses to push an
 * auth config that reads an unset variable, by throwing on the read, so the
 * throw is caught: the CI's throwaway backend and a deployment not set up for
 * sign-in still deploy. Checked on a local backend (2026-12-05): set, Convex
 * lists Clerk as the provider; unset, none. A test like `name in process.env`
 * does not work: it is false even when the variable is set.
 */
function clerkIssuer(): string | undefined {
  try {
    return process.env.CLERK_JWT_ISSUER_DOMAIN;
  } catch {
    return undefined;
  }
}

const issuer = clerkIssuer();

export default {
  providers: issuer ? [{ domain: issuer, applicationID: "convex" }] : [],
} satisfies AuthConfig;
