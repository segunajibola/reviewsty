import { cn } from "@/lib/utils";

/** The Reviewsty mark: a feedback bubble with a check (feedback found and fixed). Same artwork as src/app/icon.svg. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden className={cn("size-7 shrink-0", className)}>
      <rect width="64" height="64" rx="14" className="fill-primary" />
      <path d="M21 13h22a9 9 0 0 1 9 9v13a9 9 0 0 1-9 9H30l-9.5 8.2a1 1 0 0 1-1.6-.9L20 44a9 9 0 0 1-8-9V22a9 9 0 0 1 9-9z" fill="#fff" />
      <path d="M23.5 28.5l6 6 11.5-11.5" fill="none" className="stroke-primary" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
