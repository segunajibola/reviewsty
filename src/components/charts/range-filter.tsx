"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const PRESETS = [
  { key: "30d", label: "30 days" },
  { key: "90d", label: "90 days" },
  { key: "12m", label: "12 months" },
  { key: "all", label: "All time" },
] as const;

export function RangeFilter({ current }: { current: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [pending, start] = useTransition();
  const [from, setFrom] = useState(sp.get("from") ?? "");
  const [to, setTo] = useState(sp.get("to") ?? "");
  const go = (params: Record<string, string>) => {
    const next = new URLSearchParams(sp.toString());
    ["range", "from", "to"].forEach((k) => next.delete(k));
    Object.entries(params).forEach(([k, v]) => next.set(k, v));
    start(() => router.push(`${pathname}?${next}`));
  };
  return (
    <div className="mb-6 flex flex-wrap items-center gap-2">
      <div className="flex rounded-lg border bg-card p-0.5" role="group" aria-label="Date range">
        {PRESETS.map((p) => (
          <button
            key={p.key}
            type="button"
            aria-pressed={current === p.key}
            onClick={() => go({ range: p.key })}
            className={cn("rounded-md px-2.5 py-1 text-sm", current === p.key ? "bg-muted font-medium" : "text-muted-foreground hover:text-foreground")}
          >
            {p.label}
          </button>
        ))}
      </div>
      <form
        className="flex items-center gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          if (from && to) go({ range: "custom", from, to });
        }}
      >
        <Input type="date" aria-label="From" className="h-8 w-auto" value={from} onChange={(e) => setFrom(e.target.value)} />
        <span className="text-muted-foreground">→</span>
        <Input type="date" aria-label="To" className="h-8 w-auto" value={to} onChange={(e) => setTo(e.target.value)} />
        <Button type="submit" size="sm" variant={current === "custom" ? "secondary" : "outline"} disabled={!from || !to}>Apply</Button>
      </form>
      {pending && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
    </div>
  );
}
