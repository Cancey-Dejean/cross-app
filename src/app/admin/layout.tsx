import { ClerkProvider } from "@clerk/nextjs";
import { shadcn } from "@clerk/ui/themes";
import type { Metadata } from "next";

import { AdminConvexProvider } from "@/components/admin/admin-convex-provider";
import {
  ADMIN_HOME_URL,
  ADMIN_SIGN_IN_URL,
  ADMIN_SIGN_UP_URL,
} from "@/components/admin/admin-routes";
import { adminSignInConfigured } from "@/components/admin/admin-setup-notice";
import { TooltipProvider } from "@/components/ui/tooltip";

export const metadata: Metadata = {
  title: "Admin · Cross App",
  robots: { index: false, follow: false },
};

/**
 * The admin pages (ADR 0014). Clerk and the signed-in Convex client are set up
 * here only, so the public pages load neither. Without a publishable key the
 * pages render on their own and each shows `AdminSetupNotice`; the layout
 * still renders them, so Next can validate every segment.
 */
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  if (!adminSignInConfigured()) return children;
  return (
    <ClerkProvider
      appearance={{
        theme: shadcn,
        // The Study Desk's --input is a border colour; Clerk's shadcn theme
        // paints fields with it, which leaves dark text on mid-grey.
        variables: { colorInput: "var(--card)" },
      }}
      signInUrl={ADMIN_SIGN_IN_URL}
      signUpUrl={ADMIN_SIGN_UP_URL}
      signInFallbackRedirectUrl={ADMIN_HOME_URL}
      signUpFallbackRedirectUrl={ADMIN_HOME_URL}
    >
      <AdminConvexProvider>
        <TooltipProvider>{children}</TooltipProvider>
      </AdminConvexProvider>
    </ClerkProvider>
  );
}
