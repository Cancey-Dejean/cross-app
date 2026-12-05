import type { Metadata } from "next";

import { AdminSetupNotice, adminSignInConfigured } from "@/components/admin/admin-setup-notice";
import { EmbeddingsDashboard } from "@/components/admin/embeddings-dashboard";

export const metadata: Metadata = { title: "Embeddings · Admin · Cross App" };

/** The embedding models and their jobs, with an administrator's actions (ADR 0014). */
export default function EmbeddingsAdminPage() {
  if (!adminSignInConfigured()) return <AdminSetupNotice />;
  return <EmbeddingsDashboard />;
}
