"use client";

import { useAction, useMutation } from "convex/react";
import { ConvexError } from "convex/values";
import { type ReactNode, useId, useState } from "react";

import { api } from "../../../convex/_generated/api";
import type { JobSummary, ModelSummary } from "../../../convex/adminEmbeddings";
import type { Cutover } from "../../../convex/embeddingCutover";
import type { Backfill, Validation } from "../../../convex/embeddingMigration";
import { isAdminFailed, isAdminRefused } from "../../../convex/lib/admin";
import type { ModelIdentity } from "../../../convex/lib/embeddings/types";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const numbers = new Intl.NumberFormat("en");
export const modelName = (model: Pick<ModelSummary, "provider" | "model">) =>
  `${model.provider} ${model.model}`;
const identityOf = ({ provider, model, dimensions, revision, preprocessingVersion }: ModelIdentity) => ({
  provider,
  model,
  dimensions,
  revision,
  preprocessingVersion,
});

/** Why an action did not happen, in words for the page. */
function failureMessage(error: unknown) {
  if (error instanceof ConvexError) {
    if (isAdminFailed(error.data)) return error.data.message;
    if (isAdminRefused(error.data)) {
      return error.data.code === "signed-out"
        ? "Convex did not accept the sign-in; sign in again."
        : "This account is not an administrator.";
    }
  }
  return "The action failed. Nothing was confirmed; check the jobs and models before trying again.";
}

type Run =
  | { status: "idle" }
  | { status: "running" }
  | { status: "done"; result: ReactNode }
  | { status: "failed"; message: string };

/**
 * A button that opens a confirmation, runs the action on confirm, and shows
 * what happened in the same dialog. Nothing runs before the confirmation.
 */
function ConfirmAction({
  label,
  accessibleLabel,
  title,
  description,
  children,
  confirmLabel,
  destructive = false,
  canConfirm = true,
  run,
  onReset,
}: {
  label: string;
  accessibleLabel?: string;
  title: string;
  description: ReactNode;
  /** Options shown before the confirmation. */
  children?: ReactNode;
  confirmLabel: string;
  destructive?: boolean;
  canConfirm?: boolean;
  /** Runs the action and says what happened. */
  run: () => Promise<ReactNode>;
  /** Called when the dialog opens, to reset its options. */
  onReset?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<Run>({ status: "idle" });
  const running = state.status === "running";
  const finished = state.status === "done";

  function openChange(next: boolean) {
    // The dialog stays open while the action runs, so its result is seen.
    if (running) return;
    if (next) {
      setState({ status: "idle" });
      onReset?.();
    }
    setOpen(next);
  }

  async function confirm() {
    setState({ status: "running" });
    try {
      setState({ status: "done", result: await run() });
    } catch (error) {
      setState({ status: "failed", message: failureMessage(error) });
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={openChange}>
      <AlertDialogTrigger
        render={<Button variant={destructive ? "destructive" : "outline"} size="sm" />}
        aria-label={accessibleLabel}
      >
        {label}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription render={<div />}>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {!finished && children && (
          <fieldset disabled={running} className="flex flex-col gap-3 text-sm">
            {children}
          </fieldset>
        )}
        {finished && (
          <div role="status" className="flex flex-col gap-2 text-sm">
            {state.result}
          </div>
        )}
        {state.status === "failed" && (
          <p role="alert" className="text-sm text-destructive">
            {state.message}
          </p>
        )}
        <AlertDialogFooter>
          {finished ? (
            <AlertDialogCancel>Close</AlertDialogCancel>
          ) : (
            <>
              <AlertDialogCancel disabled={running}>Cancel</AlertDialogCancel>
              <AlertDialogAction
                variant={destructive ? "destructive" : "default"}
                onClick={confirm}
                disabled={running || !canConfirm}
              >
                {running ? "Working…" : confirmLabel}
              </AlertDialogAction>
            </>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** An optional limit on vectors, blank for none. */
function LimitField({
  value,
  onChange,
  label,
  hint,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  hint: string;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="number"
        inputMode="numeric"
        min={1}
        step={1}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-describedby={`${id}-hint`}
      />
      <p id={`${id}-hint`} className="text-xs text-muted-foreground">
        {hint}
      </p>
    </div>
  );
}

/** A positive whole number, `null` when blank, or `undefined` when invalid. */
function parseLimit(value: string): number | null | undefined {
  if (!value.trim()) return null;
  const limit = Number(value);
  return Number.isInteger(limit) && limit > 0 ? limit : undefined;
}

function CheckOption({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
}) {
  return (
    <Label className="items-start font-normal leading-snug">
      <Checkbox checked={checked} onCheckedChange={onChange} className="mt-0.5" />
      <span>{children}</span>
    </Label>
  );
}

function backfillResult({ coverage }: Backfill) {
  const needed = coverage.stale + coverage.missing;
  return (
    <p>
      Job started for {numbers.format(needed)} of {numbers.format(coverage.passages)} passages (
      {numbers.format(coverage.stale)} stale, {numbers.format(coverage.missing)} missing). Its
      progress shows in the jobs table.
    </p>
  );
}

/**
 * Registers an allowlisted model if needed, and starts a job for every passage
 * search reads that lacks a current vector from it.
 */
export function StartBackfill({
  model,
  label = "Backfill",
}: {
  model: ModelIdentity;
  label?: string;
}) {
  const start = useAction(api.adminEmbeddingActions.startBackfill);
  const [limit, setLimit] = useState("");
  const parsed = parseLimit(limit);
  return (
    <ConfirmAction
      label={label}
      accessibleLabel={`${label}: ${modelName(model)}`}
      title={`Backfill ${modelName(model)}?`}
      description={
        <>
          <p>
            Sends every passage search reads that has no current vector from this model to OpenAI,
            64 at a time. This costs money. Search keeps using the model it serves now.
          </p>
          <p className="mt-2">A model with no record yet is registered as building.</p>
        </>
      }
      confirmLabel="Start backfill"
      canConfirm={parsed !== undefined}
      onReset={() => setLimit("")}
      run={async () =>
        backfillResult(
          await start({ ...identityOf(model), ...(parsed === null ? {} : { maxVectors: parsed! }) }),
        )
      }
    >
      <LimitField
        label="Stop after this many vectors (optional)"
        hint="For a trial batch, to measure storage first. Blank embeds everything needed."
        value={limit}
        onChange={setLimit}
      />
    </ConfirmAction>
  );
}

function ValidationResult({ validation }: { validation: Validation }) {
  return (
    <>
      <p className="font-medium">
        {validation.passed
          ? "Every gate passed: the model is ready."
          : `Not passed: the model stays ${validation.status}.`}
      </p>
      <ul className="flex flex-col gap-1">
        {validation.gates.map((gate) => (
          <li key={gate.gate} className={gate.passed ? undefined : "text-destructive"}>
            <span className="font-medium">{gate.passed ? "Pass" : "Fail"}</span> {gate.gate}:{" "}
            {gate.detail}
          </li>
        ))}
      </ul>
      {validation.evaluation === null && (
        <p className="text-muted-foreground">
          Coverage is incomplete, so the query set was not run and nothing was sent to OpenAI.
        </p>
      )}
      <p className="text-muted-foreground">
        Query set v{validation.dataset.version} ({validation.dataset.status}). This report is not
        saved; run scripts/validate-model.mjs to keep one.
      </p>
    </>
  );
}

/** Runs the gates on a building model, and marks it ready if they pass. */
export function ValidateModel({
  model,
  querySet,
}: {
  model: ModelSummary;
  querySet: { version: string; status: string; queries: number };
}) {
  const validate = useAction(api.adminEmbeddingActions.validate);
  return (
    <ConfirmAction
      label="Validate"
      accessibleLabel={`Validate ${modelName(model)}`}
      title={`Validate ${modelName(model)}?`}
      description={
        <>
          <p>
            Checks its coverage first. If complete, runs the {querySet.queries} queries of query
            set v{querySet.version} ({querySet.status}) on it and on what search serves now: up to{" "}
            {querySet.queries * 2} OpenAI requests, which cost money, over a few minutes.
          </p>
          <p className="mt-2">It becomes ready only if every gate passes. Search does not change.</p>
        </>
      }
      confirmLabel="Validate"
      run={async () => (
        <ValidationResult validation={await validate({ modelConfigId: model._id })} />
      )}
    />
  );
}

function cutoverResult(cutover: Cutover, name: string) {
  return cutover.switched ? (
    <p>
      Search now uses {name}.
      {!cutover.gate.passed && ` Its coverage is incomplete: ${cutover.gate.detail}`}
    </p>
  ) : (
    <p>Search did not change: {cutover.gate.detail}</p>
  );
}

/** Switches search to a ready model, after checking its coverage again. */
export function ActivateModel({
  model,
  active,
}: {
  model: ModelSummary;
  active: ModelSummary | undefined;
}) {
  const activate = useAction(api.adminEmbeddingActions.activate);
  return (
    <ConfirmAction
      label="Activate"
      accessibleLabel={`Activate ${modelName(model)}`}
      title={`Make ${modelName(model)} serve search?`}
      description={
        <p>
          Its coverage is checked again first; if any passage lacks a current vector, nothing
          changes. Otherwise every search uses it from now on, and{" "}
          {active ? `${modelName(active)} becomes the rollback target.` : "keyword search alone is no longer used."}
        </p>
      }
      confirmLabel="Activate"
      run={async () => cutoverResult(await activate({ modelConfigId: model._id }), modelName(model))}
    />
  );
}

/** Switches search back to the model the last activation replaced. */
export function RollBack({
  target,
  active,
}: {
  target: ModelSummary;
  active: ModelSummary | undefined;
}) {
  const rollback = useAction(api.adminEmbeddingActions.rollback);
  const [allowIncomplete, setAllowIncomplete] = useState(false);
  return (
    <ConfirmAction
      label="Roll back"
      accessibleLabel={`Roll back to ${modelName(target)}`}
      title={`Roll back to ${modelName(target)}?`}
      description={
        <p>
          Every search uses {modelName(target)} again
          {active ? `, and ${modelName(active)} becomes the rollback target, so this can be undone` : ""}
          . If its coverage is incomplete, nothing changes unless you allow it below.
        </p>
      }
      confirmLabel="Roll back"
      destructive
      onReset={() => setAllowIncomplete(false)}
      run={async () => cutoverResult(await rollback({ allowIncomplete }), modelName(target))}
    >
      <CheckOption checked={allowIncomplete} onChange={setAllowIncomplete}>
        Roll back even if its coverage is incomplete. Passages without a current vector are then
        found by keyword search alone.
      </CheckOption>
    </ConfirmAction>
  );
}

/** Marks a model retired: no new vectors, never activated again. */
export function RetireModel({ model }: { model: ModelSummary }) {
  const retire = useMutation(api.adminEmbeddingActions.retire);
  const isRollbackTarget = model.role === "rollback";
  const [endRollback, setEndRollback] = useState(false);
  return (
    <ConfirmAction
      label="Retire"
      accessibleLabel={`Retire ${modelName(model)}`}
      title={`Retire ${modelName(model)}?`}
      description={
        <p>
          It gets no new vectors and can never serve search again. Nothing is deleted yet: its
          vectors stay until you clean it up.
        </p>
      }
      confirmLabel="Retire"
      destructive
      canConfirm={!isRollbackTarget || endRollback}
      onReset={() => setEndRollback(false)}
      run={async () => {
        await retire({ modelConfigId: model._id, ...(isRollbackTarget ? { endRollback } : {}) });
        return <p>{modelName(model)} is retired.</p>;
      }}
    >
      {isRollbackTarget && (
        <CheckOption checked={endRollback} onChange={setEndRollback}>
          It is the rollback target. Give up rolling back to it.
        </CheckOption>
      )}
    </ConfirmAction>
  );
}

/** Deletes a retired model's vectors, after its name is typed. */
export function CleanUpModel({ model }: { model: ModelSummary }) {
  const cleanup = useMutation(api.adminEmbeddingActions.cleanup);
  const [typed, setTyped] = useState("");
  const id = useId();
  return (
    <ConfirmAction
      label="Delete vectors"
      accessibleLabel={`Delete the vectors of ${modelName(model)}`}
      title={`Delete every vector of ${modelName(model)}?`}
      description={
        <p>
          This cannot be undone: the model could only be used again after a full backfill, which
          costs money. Its record and its jobs stay, as history.
        </p>
      }
      confirmLabel="Delete vectors"
      destructive
      canConfirm={typed.trim() === model.model}
      onReset={() => setTyped("")}
      run={async () => {
        const deleted = await cleanup({ modelConfigId: model._id });
        return (
          <p>
            Deleted {numbers.format(deleted.vectors)} vectors and {numbers.format(deleted.records)}{" "}
            records.
            {deleted.more && " The rest are being deleted in the background; run it again if any remain."}
          </p>
        );
      }}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={id}>
          Type <code className="font-mono">{model.model}</code> to confirm
        </Label>
        <Input id={id} value={typed} onChange={(event) => setTyped(event.target.value)} autoComplete="off" />
      </div>
    </ConfirmAction>
  );
}

/** The actions a model's row offers, by its status and role. */
export function ModelActions({
  model,
  active,
  querySet,
}: {
  model: ModelSummary;
  active: ModelSummary | undefined;
  querySet: { version: string; status: string; queries: number };
}) {
  const actions: ReactNode[] = [];
  if (model.status !== "retired" && model.role !== "active" && model.allowlisted) {
    actions.push(<StartBackfill key="backfill" model={model} />);
    if (model.status === "building") {
      actions.push(<ValidateModel key="validate" model={model} querySet={querySet} />);
    }
    if (model.status === "ready") {
      actions.push(<ActivateModel key="activate" model={model} active={active} />);
    }
  }
  if (model.status !== "retired" && model.role !== "active") {
    actions.push(<RetireModel key="retire" model={model} />);
  }
  if (model.status === "retired") actions.push(<CleanUpModel key="cleanup" model={model} />);
  if (!actions.length) return <span className="text-muted-foreground">None</span>;
  return <div className="flex flex-wrap gap-2">{actions}</div>;
}

/** Pause a running job, or resume a paused or failed one. */
export function JobActions({ job, name }: { job: JobSummary; name: string }) {
  const pause = useMutation(api.adminEmbeddingActions.pauseJob);
  const resume = useMutation(api.adminEmbeddingActions.resumeJob);
  const reached = job.maxVectors !== null && job.processed >= job.maxVectors;
  const initial = job.maxVectors === null || reached ? "" : String(job.maxVectors);
  const [limit, setLimit] = useState(initial);
  const parsed = parseLimit(limit);

  if (job.status === "running") {
    return (
      <ConfirmAction
        label="Pause"
        accessibleLabel={`Pause the job for ${name}`}
        title={`Pause the job for ${name}?`}
        description={<p>It stops after the step in progress. Resume carries it on from there.</p>}
        confirmLabel="Pause"
        run={async () => {
          await pause({ jobId: job._id });
          return <p>The job pauses after its current step.</p>;
        }}
      />
    );
  }
  if (job.status === "paused" || job.status === "failed") {
    return (
      <ConfirmAction
        label="Resume"
        accessibleLabel={`Resume the job for ${name}`}
        title={`Resume the job for ${name}?`}
        description={
          <p>
            It carries on from its last checkpoint, sending passages without a current vector to
            OpenAI. This costs money.
            {reached &&
              ` It stopped at its limit of ${numbers.format(job.maxVectors!)} vectors; set a higher one, or leave it blank to finish.`}
          </p>
        }
        confirmLabel="Resume"
        canConfirm={parsed !== undefined && (parsed === null || parsed > job.processed)}
        onReset={() => setLimit(initial)}
        run={async () => {
          await resume({ jobId: job._id, maxVectors: parsed ?? null });
          return <p>The job is running again.</p>;
        }}
      >
        <LimitField
          label="Stop once the job has written this many vectors (optional)"
          hint={`It has written ${numbers.format(job.processed)}. Blank removes the limit.`}
          value={limit}
          onChange={setLimit}
        />
      </ConfirmAction>
    );
  }
  return <span className="text-muted-foreground">None</span>;
}
