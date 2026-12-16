"use client";

import { useCallback, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { ActionState } from "@/lib/action";

/**
 * Runs a Server Action inside a transition, shows a toast with the result
 * (with an Upgrade shortcut when the plan lacks a feature) and refreshes.
 */
export function useServerAction() {
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const run = useCallback(
    <T,>(fn: () => Promise<ActionState<T>>, opts: { refresh?: boolean; onSuccess?: (res: ActionState<T>) => void; silent?: boolean } = {}) =>
      new Promise<ActionState<T>>((resolve) => {
        startTransition(async () => {
          let res: ActionState<T>;
          try {
            res = await fn();
          } catch (e) {
            // redirect() inside an action throws a special error Next handles; rethrow it.
            if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")) throw e;
            res = { error: "Something went wrong. Please try again." };
          }
          if (res.error) {
            toast.error(res.error, res.upgrade ? { action: { label: "Upgrade", onClick: () => router.push("/billing") } } : undefined);
          } else {
            if (res.message && !opts.silent) toast.success(res.message);
            opts.onSuccess?.(res);
            if (opts.refresh !== false) router.refresh();
          }
          resolve(res);
        });
      }),
    [router],
  );
  return { pending, run };
}
