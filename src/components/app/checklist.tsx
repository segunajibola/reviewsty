import Link from "next/link";
import { CheckCircle2, Circle } from "lucide-react";
import { ActionButton } from "@/components/app/action-button";
import { dismissChecklist } from "@/app/actions/growth";
import { checklistItems, type ChecklistInput } from "@/lib/checklist";

export function GettingStarted(props: ChecklistInput) {
  const items = checklistItems(props);
  const done = items.filter((i) => i.done).length;
  if (done === items.length || props.business.checklist_dismissed_at) return null;
  return (
    <section className="mb-6 rounded-xl border bg-card">
      <div className="flex items-start justify-between gap-3 border-b px-4 py-3">
        <div>
          <h2 className="text-sm font-medium">Getting started</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">{done} of {items.length} done</p>
        </div>
        {props.isManager && (
          <ActionButton size="sm" variant="ghost" action={dismissChecklist.bind(null, true)}>
            Hide
          </ActionButton>
        )}
      </div>
      <div className="h-1 bg-muted" aria-hidden>
        <div className="h-full bg-primary" style={{ width: `${Math.round((done / items.length) * 100)}%` }} />
      </div>
      <ul className="grid gap-1 p-3 sm:grid-cols-2">
        {items.map((i) => (
          <li key={i.key}>
            <Link href={i.href} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-muted">
              {i.done ? <CheckCircle2 className="size-4 shrink-0 text-emerald-600" /> : <Circle className="size-4 shrink-0 text-muted-foreground" />}
              <span className={i.done ? "text-muted-foreground line-through" : ""}>{i.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
