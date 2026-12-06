/**
 * Who is an administrator (ADR 0014): a signed-in user whose Clerk user ID is
 * in `ADMIN_USER_IDS` on the Convex deployment, separated by commas. The list
 * lives on the deployment, never in the browser: Convex checks it on every
 * call, whatever the page shows.
 */
import { ConvexError } from "convex/values";

import type { ActionCtx, QueryCtx } from "../_generated/server";

export type AdminAccess = "signed-out" | "forbidden" | "admin";

/** The Clerk user IDs allowed in, from the deployment's environment. */
export function adminUserIds(value = process.env.ADMIN_USER_IDS): Set<string> {
  return new Set(
    (value ?? "")
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean),
  );
}

/** Whether the caller is signed in, and if so whether they are an administrator. */
export async function adminAccess(ctx: Pick<QueryCtx | ActionCtx, "auth">): Promise<AdminAccess> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return "signed-out";
  return adminUserIds().has(identity.subject) ? "admin" : "forbidden";
}

/** What a refused admin call carries, so the page can say why. */
export type AdminRefused = { code: "signed-out" | "forbidden" };

export function isAdminRefused(data: unknown): data is AdminRefused {
  const code = (data as { code?: unknown } | null)?.code;
  return code === "signed-out" || code === "forbidden";
}

/** Throws unless the caller is an administrator. */
export async function requireAdmin(ctx: Pick<QueryCtx | ActionCtx, "auth">) {
  const access = await adminAccess(ctx);
  if (access !== "admin") throw new ConvexError<AdminRefused>({ code: access });
}

/**
 * What an administrator's action carries when the step it calls refuses, for
 * example a model that is not `ready`. A deployment hides the message of a
 * plain `Error` from the browser; the dashboard needs it to say why.
 */
export type AdminFailed = { code: "failed"; message: string };

export function isAdminFailed(data: unknown): data is AdminFailed {
  const found = data as { code?: unknown; message?: unknown } | null;
  return found?.code === "failed" && typeof found.message === "string";
}

/**
 * Checks for an administrator, then runs `step`. A refusal from the step
 * comes back as `AdminFailed`, with its message.
 */
export async function asAdmin<T>(
  ctx: Pick<QueryCtx | ActionCtx, "auth">,
  step: () => Promise<T>,
): Promise<T> {
  await requireAdmin(ctx);
  try {
    return await step();
  } catch (error) {
    if (error instanceof ConvexError) throw error;
    const message = error instanceof Error ? error.message : String(error);
    throw new ConvexError<AdminFailed>({ code: "failed", message });
  }
}
