"use client";

import { Button } from "@/components/ui/button";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-md rounded-xl border bg-card p-6 text-center">
      <h2 className="font-semibold">Something went wrong</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        We couldn&apos;t load this page. {error.digest ? `Reference: ${error.digest}` : "Please try again."}
      </p>
      <Button className="mt-4" onClick={reset}>Try again</Button>
    </div>
  );
}
