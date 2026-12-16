import type { FieldErrors } from "@/lib/validation";

/** Shape returned by every Server Action. */
export interface ActionState<T = unknown> {
  ok?: boolean;
  message?: string;
  error?: string;
  fieldErrors?: FieldErrors;
  /** Set when the action was refused because the plan lacks a feature. */
  upgrade?: boolean;
  data?: T;
}

export const initialActionState: ActionState = {};

/** Turn a Postgres/PostgREST error into a message safe to show users. */
export function friendlyDbError(
  error: { message?: string; code?: string } | null | undefined,
  fallback = "Something went wrong. Please try again.",
) {
  if (!error) return fallback;
  const msg = error.message ?? "";
  if (error.code === "23505") return "That already exists.";
  if (error.code === "42501" || /row-level security|permission denied|Not allowed/i.test(msg))
    return "You don't have permission to do that on your current plan or role.";
  if (error.code === "23514") return "Some values aren't allowed. Please check the form.";
  // Messages raised deliberately by our SQL functions are user-facing.
  if (error.code === "P0001" && msg && !/^[A-Z_]+(:|$)/.test(msg)) return msg;
  return fallback;
}
