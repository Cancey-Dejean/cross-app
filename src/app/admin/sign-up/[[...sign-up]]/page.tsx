import { SignUp } from "@clerk/nextjs";
import type { Metadata } from "next";
import { Suspense } from "react";

import { ADMIN_SIGN_UP_URL } from "@/components/admin/admin-routes";
import { AdminSetupNotice, adminSignInConfigured } from "@/components/admin/admin-setup-notice";

export const metadata: Metadata = { title: "Sign up · Admin · Cross App" };

/**
 * Clerk's sign-up form for the admin pages (ADR 0014). It reads the address
 * at request time, so it sits inside `Suspense` (Cache Components).
 */
export default function AdminSignUpPage() {
  if (!adminSignInConfigured()) return <AdminSetupNotice />;
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <Suspense>
        <SignUp path={ADMIN_SIGN_UP_URL} />
      </Suspense>
    </main>
  );
}
