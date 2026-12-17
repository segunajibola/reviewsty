"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/settings", label: "Business profile" },
  { href: "/settings/google", label: "Google reviews" },
  { href: "/settings/branding", label: "Branding" },
  { href: "/settings/widget", label: "Website widget" },
  { href: "/settings/alerts", label: "Alerts" },
  { href: "/settings/staff", label: "Staff" },
  { href: "/settings/locations", label: "Locations" },
  { href: "/settings/team", label: "Team" },
  { href: "/settings/referrals", label: "Refer & earn" },
  { href: "/settings/account", label: "Your account" },
];

export function SettingsNav() {
  const path = usePathname();
  return (
    <nav aria-label="Settings" className="mb-6 flex gap-1 overflow-x-auto border-b">
      {ITEMS.map((i) => {
        const active = path === i.href;
        return (
          <Link key={i.href} href={i.href} aria-current={active ? "page" : undefined} className={cn("-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm", active ? "border-primary font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>
            {i.label}
          </Link>
        );
      })}
    </nav>
  );
}
