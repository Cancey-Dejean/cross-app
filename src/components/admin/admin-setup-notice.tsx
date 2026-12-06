import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

/**
 * Whether the app has Clerk's publishable key. Without it the admin pages show
 * {@link AdminSetupNotice} and load nothing from Clerk (ADR 0014).
 */
export function adminSignInConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);
}

/** What an admin page shows in place of itself until sign-in is set up. */
export function AdminSetupNotice() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-4 p-6">
      <h1 className="text-2xl font-bold">Cross App admin</h1>
      <Alert>
        <AlertTitle>Sign-in is not set up</AlertTitle>
        <AlertDescription>
          The admin pages need Clerk keys in the app&apos;s environment and the Clerk issuer on the
          Convex deployment. See ADR 0014.
        </AlertDescription>
      </Alert>
    </main>
  );
}
