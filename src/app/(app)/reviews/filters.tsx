"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { selectClass } from "@/components/form";

export function ReviewFilters({ campaigns, followUps = false }: { campaigns: { id: string; name: string }[]; followUps?: boolean }) {
  const router = useRouter();
  const sp = useSearchParams();
  const [q, setQ] = useState(sp.get("q") ?? "");
  const [pending, start] = useTransition();
  const set = (key: string, value: string) => {
    const next = new URLSearchParams(sp.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete("page");
    start(() => router.push(`/reviews?${next.toString()}`));
  };
  const active = ["q", "sentiment", "campaign", "rating", "from", "to", "archived", "attention"].some((k) => sp.get(k));
  const cls = selectClass + " h-8 w-auto";
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2" aria-busy={pending}>
      <form
        className="relative min-w-52 flex-1"
        onSubmit={(e) => {
          e.preventDefault();
          set("q", q.trim());
        }}
      >
        <Search className="pointer-events-none absolute top-2 left-2.5 size-4 text-muted-foreground" />
        <Input aria-label="Search reviews" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search feedback or names…" className="h-8 pl-8" />
      </form>
      {followUps && (
        <select aria-label="Follow-up" className={cls} value={sp.get("attention") ?? ""} onChange={(e) => set("attention", e.target.value)}>
          <option value="">All feedback</option>
          <option value="open">Needs attention</option>
          <option value="resolved">Resolved</option>
        </select>
      )}
      <select aria-label="Sentiment" className={cls} value={sp.get("sentiment") ?? ""} onChange={(e) => set("sentiment", e.target.value)}>
        <option value="">All sentiment</option>
        <option value="positive">Positive</option>
        <option value="neutral">Neutral</option>
        <option value="mixed">Mixed</option>
        <option value="negative">Negative</option>
      </select>
      <select aria-label="Campaign" className={cls} value={sp.get("campaign") ?? ""} onChange={(e) => set("campaign", e.target.value)}>
        <option value="">All campaigns</option>
        {campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
      <select aria-label="Rating" className={cls} value={sp.get("rating") ?? ""} onChange={(e) => set("rating", e.target.value)}>
        <option value="">Any rating</option>
        {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} star{n > 1 ? "s" : ""}</option>)}
        <option value="none">No rating</option>
      </select>
      <Input aria-label="From date" type="date" className="h-8 w-auto" value={sp.get("from") ?? ""} onChange={(e) => set("from", e.target.value)} />
      <Input aria-label="To date" type="date" className="h-8 w-auto" value={sp.get("to") ?? ""} onChange={(e) => set("to", e.target.value)} />
      <select aria-label="Archived" className={cls} value={sp.get("archived") ?? ""} onChange={(e) => set("archived", e.target.value)}>
        <option value="">Hide archived</option>
        <option value="only">Archived only</option>
      </select>
      {active && (
        <Button variant="ghost" size="sm" onClick={() => { setQ(""); start(() => router.push("/reviews")); }}>
          <X /> Clear
        </Button>
      )}
    </div>
  );
}
