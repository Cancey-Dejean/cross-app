"use client";

import { UserButton, useUser } from "@clerk/nextjs";
import { useAction, useConvexAuth, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { type ReactNode, useState } from "react";

import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import type { JobSummary, ModelSummary, Overview } from "../../../convex/adminEmbeddings";
import type { Coverage } from "../../../convex/lib/embeddings/coverage";
import { isAdminRefused } from "../../../convex/lib/admin";
import { AdminSidebar } from "@/components/admin/admin-sidebar";
import {
  JobActions,
  ModelActions,
  modelName,
  RollBack,
  StartBackfill,
} from "@/components/admin/embedding-actions";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export type AdminOverview = Extract<Overview, { access: "admin" }>;

const numbers = new Intl.NumberFormat("en");
const times = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });
const time = (value: number | null) => (value === null ? "Never" : times.format(value));

/** The embeddings dashboard (ADR 0014). */
export function EmbeddingsDashboard() {
  return (
    <AdminShell account={<UserButton />}>
      <DashboardBody />
    </AdminShell>
  );
}

/**
 * The page around the dashboard: shadcn's `sidebar-02` layout, a header with
 * the signed-in account, and the main column. `account` is a slot so that the
 * design preview can render it without Clerk.
 */
export function AdminShell({ account, children }: { account?: ReactNode; children: ReactNode }) {
  return (
    <SidebarProvider>
      <AdminSidebar />
      <SidebarInset className="min-w-0">
        <header className="sticky top-0 z-10 flex h-16 shrink-0 items-center gap-2 border-b bg-background px-4">
          <SidebarTrigger className="-ml-1" />
          <Separator orientation="vertical" className="mr-2 data-vertical:h-4 data-vertical:self-auto" />
          <Breadcrumb>
            <BreadcrumbList>
              <BreadcrumbItem className="hidden md:block">Admin</BreadcrumbItem>
              <BreadcrumbSeparator className="hidden md:block" />
              <BreadcrumbItem>
                <BreadcrumbPage>Embeddings</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
          {account && <div className="ml-auto">{account}</div>}
        </header>
        {/* SidebarInset is the page's <main>. */}
        <div className="flex min-w-0 flex-1 flex-col gap-8 p-4 md:p-6">
          <h1 className="text-2xl font-semibold">Embeddings</h1>
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}

/** What the signed-in visitor may see. */
function DashboardBody() {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const overview = useQuery(api.adminEmbeddings.overview, isAuthenticated ? {} : "skip");

  if (isLoading || (isAuthenticated && overview === undefined)) return <Loading />;
  if (!isAuthenticated || overview?.access === "signed-out") {
    return (
      <Alert>
        <AlertTitle>Convex did not accept the sign-in</AlertTitle>
        <AlertDescription>
          You are signed in to Clerk, but the Convex deployment does not trust Clerk yet. Set
          CLERK_JWT_ISSUER_DOMAIN on the deployment and turn on Clerk&apos;s Convex integration
          (ADR 0014).
        </AlertDescription>
      </Alert>
    );
  }
  if (overview?.access === "forbidden") return <NotAnAdministrator />;
  if (overview?.access !== "admin") return <Loading />;
  return <EmbeddingsSections overview={overview} />;
}

function Loading() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading">
      <div className="grid gap-4 lg:grid-cols-3">
        <Skeleton className="h-32" />
        <Skeleton className="h-32" />
        <Skeleton className="h-32" />
      </div>
      <Skeleton className="h-48" />
    </div>
  );
}

function NotAnAdministrator() {
  const { user } = useUser();
  return (
    <Alert variant="destructive">
      <AlertTitle>This account is not an administrator</AlertTitle>
      <AlertDescription>
        Only accounts listed in ADMIN_USER_IDS on the Convex deployment can see this page.
        {user && (
          <>
            {" "}
            This account&apos;s ID is <code className="font-mono">{user.id}</code>.
          </>
        )}
      </AlertDescription>
    </Alert>
  );
}

/** The overview, models and jobs, for an administrator. */
export function EmbeddingsSections({ overview }: { overview: AdminOverview }) {
  const byId = new Map(overview.models.map((model) => [model._id, model]));
  const active = overview.settings?.activeModelConfigId
    ? byId.get(overview.settings.activeModelConfigId)
    : undefined;
  const rollback = overview.settings?.previousModelConfigId
    ? byId.get(overview.settings.previousModelConfigId)
    : undefined;
  const lastIndexed = overview.models.reduce<number | null>(
    (latest, model) =>
      model.lastIndexedAt !== null && (latest === null || model.lastIndexedAt > latest)
        ? model.lastIndexedAt
        : latest,
    null,
  );
  const failed = overview.jobs.filter((job) => job.status === "failed");
  const building = overview.models.filter((model) => model.status === "building");

  return (
    <>
      <section
        id="overview"
        aria-labelledby="overview-title"
        className="@container flex min-w-0 scroll-mt-20 flex-col gap-4"
      >
        <h2 id="overview-title" className="text-lg font-semibold">
          Overview
        </h2>
        {failed.length > 0 && (
          <Alert variant="destructive">
            <AlertTitle>
              {failed.length === 1 ? "1 job failed" : `${failed.length} jobs failed`}
            </AlertTitle>
            <AlertDescription>
              <ul className="flex flex-col gap-1">
                {failed.map((job) => (
                  <li key={job._id}>
                    {modelLabel(byId, job.modelConfigId)}, {time(job.updatedAt)}:{" "}
                    {job.errorSummary ?? "no error recorded"}
                  </li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        )}
        <div className="grid gap-4 @2xl:grid-cols-3">
          <Card>
            <CardHeader>
              <CardDescription>Serving search</CardDescription>
              <CardTitle>{active ? modelName(active) : "Keyword search only"}</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              {active
                ? `${numbers.format(active.dimensions)} dimensions, revision ${active.revision}`
                : "No model is active."}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardDescription>Rollback target</CardDescription>
              <CardTitle>{rollback ? modelName(rollback) : "None"}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col items-start gap-3 text-sm text-muted-foreground">
              {rollback
                ? `Revision ${rollback.revision}; its vectors are kept.`
                : "Nothing to roll back to."}
              {rollback && active && <RollBack target={rollback} active={active} />}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardDescription>Last successful indexing</CardDescription>
              <CardTitle>{time(lastIndexed)}</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              {building.length
                ? `${building.length === 1 ? "1 model is" : `${building.length} models are`} being built.`
                : "No model is being built."}
            </CardContent>
          </Card>
        </div>
      </section>

      <section
        id="models"
        aria-labelledby="models-title"
        className="flex min-w-0 scroll-mt-20 flex-col gap-4"
      >
        <h2 id="models-title" className="text-lg font-semibold">
          Models
        </h2>
        {overview.models.length ? (
          <ModelsTable models={overview.models} active={active} querySet={overview.querySet} />
        ) : (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>No models registered</EmptyTitle>
              <EmptyDescription>Search uses keywords alone until a model is built.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}
        {overview.unregistered.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Allowlisted, not built yet</CardTitle>
              <CardDescription>
                A backfill registers the model as building and gives it vectors, while search
                keeps its current model.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="flex flex-col gap-3">
                {overview.unregistered.map((model) => (
                  <li
                    key={`${model.model}@${model.revision}`}
                    className="flex flex-wrap items-center justify-between gap-2"
                  >
                    <span>
                      <span className="font-medium">{modelName(model)}</span>
                      <span className="text-muted-foreground">
                        {" "}
                        · {numbers.format(model.dimensions)} dimensions, revision {model.revision}
                      </span>
                    </span>
                    <StartBackfill model={model} label="Start backfill" />
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}
      </section>

      <section
        id="jobs"
        aria-labelledby="jobs-title"
        className="flex min-w-0 scroll-mt-20 flex-col gap-4"
      >
        <h2 id="jobs-title" className="text-lg font-semibold">
          Jobs
        </h2>
        {overview.jobs.length ? (
          <JobsTable jobs={overview.jobs} byId={byId} />
        ) : (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>No jobs yet</EmptyTitle>
              <EmptyDescription>Embedding jobs appear here once one starts.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}
      </section>
    </>
  );
}

function modelLabel(byId: Map<Id<"embeddingModels">, ModelSummary>, id: Id<"embeddingModels">) {
  const model = byId.get(id);
  return model ? modelName(model) : "Unknown model";
}

const STATUS_VARIANT = {
  ready: "secondary",
  building: "outline",
  retired: "ghost",
  completed: "secondary",
  running: "outline",
  pending: "outline",
  paused: "outline",
  failed: "destructive",
} as const;

function StatusBadge({ status }: { status: keyof typeof STATUS_VARIANT }) {
  return (
    <Badge variant={STATUS_VARIANT[status]} className="capitalize">
      {status}
    </Badge>
  );
}

function ModelsTable({
  models,
  active,
  querySet,
}: {
  models: ModelSummary[];
  active: ModelSummary | undefined;
  querySet: AdminOverview["querySet"];
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Model</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Role</TableHead>
          <TableHead className="text-right">Dimensions</TableHead>
          <TableHead>Revision</TableHead>
          <TableHead>Last indexed</TableHead>
          <TableHead>Coverage</TableHead>
          <TableHead>Actions</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {models.map((model) => (
          <TableRow key={model._id}>
            <TableCell className="font-medium">
              {modelName(model)}
              {!model.allowlisted && (
                <Badge variant="destructive" className="ml-2">
                  Not allowlisted
                </Badge>
              )}
            </TableCell>
            <TableCell>
              <StatusBadge status={model.status} />
            </TableCell>
            <TableCell>
              {model.role === "active" ? (
                <Badge>Serving search</Badge>
              ) : model.role === "rollback" ? (
                <Badge variant="secondary">Rollback target</Badge>
              ) : (
                <span className="text-muted-foreground">None</span>
              )}
            </TableCell>
            <TableCell className="text-right">{numbers.format(model.dimensions)}</TableCell>
            <TableCell>
              {model.revision}
              <span className="text-muted-foreground"> · preprocessing {model.preprocessingVersion}</span>
            </TableCell>
            <TableCell>{time(model.lastIndexedAt)}</TableCell>
            <TableCell>
              <CoverageCheck model={model} />
            </TableCell>
            <TableCell>
              <ModelActions model={model} active={active} querySet={querySet} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

type CoverageState =
  | { status: "idle" }
  | { status: "checking" }
  | { status: "done"; coverage: Coverage }
  | { status: "failed"; message: string };

/** Coverage reads every passage, so it is checked on request. */
function CoverageCheck({ model }: { model: ModelSummary }) {
  const check = useAction(api.adminEmbeddings.coverage);
  const [state, setState] = useState<CoverageState>({ status: "idle" });

  async function run() {
    setState({ status: "checking" });
    try {
      setState({ status: "done", coverage: await check({ modelConfigId: model._id }) });
    } catch (error) {
      const refused = error instanceof ConvexError && isAdminRefused(error.data);
      setState({
        status: "failed",
        message: refused ? "Not allowed" : "Could not check coverage",
      });
    }
  }

  if (state.status === "done") {
    const { passages, current, stale, missing } = state.coverage;
    return (
      <span>
        {numbers.format(current)} of {numbers.format(passages)} current
        {(stale > 0 || missing > 0) && (
          <span className="text-destructive">
            {" "}
            ({numbers.format(stale)} stale, {numbers.format(missing)} missing)
          </span>
        )}
      </span>
    );
  }
  return (
    <div className="flex items-center gap-2">
      <Button
        variant="outline"
        size="sm"
        onClick={run}
        disabled={state.status === "checking"}
        aria-label={`Check coverage of ${modelName(model)}`}
      >
        {state.status === "checking" ? "Checking…" : "Check"}
      </Button>
      {state.status === "failed" && (
        <span role="status" className="text-sm text-destructive">
          {state.message}
        </span>
      )}
    </div>
  );
}

function JobsTable({
  jobs,
  byId,
}: {
  jobs: JobSummary[];
  byId: Map<Id<"embeddingModels">, ModelSummary>;
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Model</TableHead>
          <TableHead>Corpus</TableHead>
          <TableHead>Status</TableHead>
          <TableHead className="min-w-40">Progress</TableHead>
          <TableHead className="text-right">Failed steps</TableHead>
          <TableHead className="text-right">Attempts</TableHead>
          <TableHead className="text-right">Tokens</TableHead>
          <TableHead>Updated</TableHead>
          <TableHead>Error</TableHead>
          <TableHead>Actions</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {jobs.map((job) => {
          const percent = job.total ? Math.round((job.processed / job.total) * 100) : 100;
          return (
            <TableRow key={job._id}>
              <TableCell className="font-medium">{modelLabel(byId, job.modelConfigId)}</TableCell>
              <TableCell>
                {job.translationCode ?? "Unknown"}
                <span className="text-muted-foreground"> · {job.kinds.join(", ")}</span>
              </TableCell>
              <TableCell>
                <StatusBadge status={job.status} />
              </TableCell>
              <TableCell>
                <div className="flex flex-col gap-1">
                  <Progress value={percent} aria-label={`${percent}% of the job done`} />
                  <span className="text-xs text-muted-foreground">
                    {numbers.format(job.processed)} of {numbers.format(job.total)}
                  </span>
                </div>
              </TableCell>
              <TableCell className="text-right">{job.failed}</TableCell>
              <TableCell className="text-right">{job.attempts}</TableCell>
              <TableCell className="text-right">{numbers.format(job.tokens)}</TableCell>
              <TableCell>{time(job.updatedAt)}</TableCell>
              <TableCell className="max-w-64 truncate" title={job.errorSummary ?? undefined}>
                {job.errorSummary ?? <span className="text-muted-foreground">None</span>}
              </TableCell>
              <TableCell>
                <JobActions job={job} name={modelLabel(byId, job.modelConfigId)} />
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
