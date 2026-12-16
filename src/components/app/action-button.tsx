"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useServerAction } from "@/lib/use-server-action";
import type { ActionState } from "@/lib/action";

/** Runs a pre-bound Server Action with toast feedback. Pass `confirm` for destructive actions. */
export function ActionButton({
  action, children, confirm, variant, size, className, disabled, onDone,
}: {
  action: () => Promise<ActionState>;
  children: React.ReactNode;
  confirm?: { title: string; description?: string; confirmLabel?: string; destructive?: boolean };
  variant?: React.ComponentProps<typeof Button>["variant"];
  size?: React.ComponentProps<typeof Button>["size"];
  className?: string;
  disabled?: boolean;
  onDone?: (res: ActionState) => void;
}) {
  const { pending, run } = useServerAction();
  const [open, setOpen] = useState(false);
  const go = async () => {
    const res = await run(action, { onSuccess: onDone });
    setOpen(false);
    return res;
  };
  const button = (
    <Button type="button" variant={variant} size={size} className={className} disabled={pending || disabled} onClick={() => (confirm ? setOpen(true) : go())}>
      {pending && <Loader2 className="animate-spin" />}
      {children}
    </Button>
  );
  if (!confirm) return button;
  return (
    <>
      {button}
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm.title}</AlertDialogTitle>
            {confirm.description && <AlertDialogDescription>{confirm.description}</AlertDialogDescription>}
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
            <AlertDialogAction variant={confirm.destructive ? "destructive" : "default"} disabled={pending} onClick={(e) => { e.preventDefault(); go(); }}>
              {pending && <Loader2 className="animate-spin" />}
              {confirm.confirmLabel ?? "Confirm"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
