import type { Metadata } from "next";
import Link from "next/link";
import { requirePlatformAdmin } from "@/lib/admin";
import { siteConfig } from "@/config/site";

export const metadata: Metadata = { title: "Platform admin", robots: { index: false, follow: false } };

const NAV = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/businesses", label: "Businesses" },
  { href: "/admin/referrals", label: "Referrals" },
];

/** Every /admin page goes through requirePlatformAdmin() (server-side allowlist). */
export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const user = await requirePlatformAdmin();
  return (
    <div className="min-h-screen bg-muted/30">
      <header className="border-b bg-background">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-4 py-3">
          <Link href="/admin" className="font-semibold">{siteConfig.name} · Platform admin</Link>
          <nav className="flex gap-1 text-sm">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className="rounded-md px-2.5 py-1 text-muted-foreground hover:bg-muted hover:text-foreground">{n.label}</Link>
            ))}
          </nav>
          <span className="ml-auto text-xs text-muted-foreground">{user.email}</span>
          <Link href="/dashboard" className="text-xs underline">Back to app</Link>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}
