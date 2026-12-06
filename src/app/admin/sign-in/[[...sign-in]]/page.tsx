import { SignIn } from "@clerk/nextjs";
import type { Metadata } from "next";
import { Suspense } from "react";

import { ADMIN_SIGN_IN_URL } from "@/components/admin/admin-routes";
import { AdminSetupNotice, adminSignInConfigured } from "@/components/admin/admin-setup-notice";

export const metadata: Metadata = { title: "Sign in · Admin · Cross App" };

/**
 * Clerk's sign-in form for the admin pages (ADR 0014). It reads the address
 * at request time, so it sits inside `Suspense` (Cache Components).
 */
export default function AdminSignInPage() {
  if (!adminSignInConfigured()) return <AdminSetupNotice />;
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <Suspense>
        <SignIn path={ADMIN_SIGN_IN_URL} />
      </Suspense>
    </main>
  );
}
