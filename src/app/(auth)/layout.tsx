import Link from "next/link";
import { redirect } from "next/navigation";
import { siteConfig } from "@/config/site";
import { isSupabaseConfigured } from "@/lib/env";
import { LogoMark } from "@/components/brand-logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  if (!isSupabaseConfigured) redirect("/setup");
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-muted/40 px-4 py-10">
      <Link href="/" className="mb-6 flex items-center gap-2 font-semibold tracking-tight">
        <LogoMark />
        {siteConfig.name}
      </Link>
      <div className="w-full max-w-sm rounded-xl border bg-card p-6 shadow-xs">{children}</div>
    </div>
  );
}
