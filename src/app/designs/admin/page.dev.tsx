"use client";

import type { Id } from "../../../../convex/_generated/dataModel";
import {
  AdminShell,
  type AdminOverview,
  EmbeddingsSections,
} from "@/components/admin/embeddings-dashboard";
import { ConvexClientProvider } from "@/components/search/convex-client";
import { TooltipProvider } from "@/components/ui/tooltip";

// Sample data only, for reviewing the layout: no sign-in, no Convex reads. The
// numbers are shaped like a migration in progress (ADR 0013), not measured.
const model = (id: string) => id as Id<"embeddingModels">;
const job = (id: string) => id as Id<"embeddingJobs">;
const SMALL = model("model-small");
const LARGE = model("model-large");
const day = 24 * 60 * 60 * 1000;
const now = Date.UTC(2026, 11, 5, 15, 0);
const corpus = 36_519;

const SAMPLE: AdminOverview = {
  access: "admin",
  settings: {
    activeModelConfigId: SMALL,
    previousModelConfigId: null,
    rankingConfigVersion: "1",
  },
  models: [
    {
      _id: SMALL,
      provider: "openai",
      model: "text-embedding-3-small",
      dimensions: 1536,
      revision: "2026-12-03",
      preprocessingVersion: "1",
      status: "ready",
      role: "active",
      allowlisted: true,
      lastIndexedAt: now - 2 * day,
    },
    {
      _id: LARGE,
      provider: "openai",
      model: "text-embedding-3-large",
      dimensions: 1536,
      revision: "2026-12-04",
      preprocessingVersion: "1",
      status: "building",
      role: null,
      allowlisted: true,
      lastIndexedAt: null,
    },
  ],
  jobs: [
    {
      _id: job("job-3"),
      _creationTime: now - 3 * 60 * 60 * 1000,
      modelConfigId: LARGE,
      status: "paused",
      kinds: ["verse", "context"],
      total: corpus,
      processed: 500,
      failed: 0,
      attempts: 1,
      tokens: 25_000,
      updatedAt: now - 2 * 60 * 60 * 1000,
      translationCode: "BSB",
      maxVectors: 500,
      startedAt: now - 3 * 60 * 60 * 1000,
      completedAt: null,
      errorSummary: null,
    },
    {
      _id: job("job-2"),
      _creationTime: now - day,
      modelConfigId: LARGE,
      status: "failed",
      kinds: ["verse", "context"],
      total: corpus,
      processed: 128,
      failed: 1,
      attempts: 3,
      tokens: 6_400,
      updatedAt: now - day + 60_000,
      translationCode: "BSB",
      maxVectors: null,
      startedAt: now - day,
      completedAt: null,
      errorSummary: "OpenAI answered 429 after 3 retries",
    },
    {
      _id: job("job-1"),
      _creationTime: now - 2 * day - 3_600_000,
      modelConfigId: SMALL,
      status: "completed",
      kinds: ["verse", "context"],
      total: corpus,
      processed: corpus,
      failed: 0,
      attempts: 1,
      tokens: 1_825_950,
      updatedAt: now - 2 * day,
      translationCode: "BSB",
      maxVectors: null,
      startedAt: now - 2 * day - 3_600_000,
      completedAt: now - 2 * day,
      errorSummary: null,
    },
  ],
  unregistered: [],
  querySet: { version: "1", status: "draft", queries: 34 },
};

/**
 * The embeddings dashboard with sample data (P7.4, actions P7.5). Development
 * only. Its action buttons open the real confirmations; confirming one asks
 * Convex without a sign-in, so it is refused and changes nothing.
 */
export default function AdminDesign() {
  return (
    <ConvexClientProvider>
      <TooltipProvider>
        <AdminShell>
          <EmbeddingsSections overview={SAMPLE} />
        </AdminShell>
      </TooltipProvider>
    </ConvexClientProvider>
  );
}
