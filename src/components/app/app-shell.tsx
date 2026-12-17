"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  BarChart3, BookOpen, ChevronsUpDown, CreditCard, FileText, LayoutDashboard, Lightbulb, ListChecks, LogOut, Megaphone, Menu, MessageSquareText, QrCode, Settings, ShieldCheck,
} from "lucide-react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { siteConfig } from "@/config/site";
import { signOut } from "@/app/actions/auth";
import { switchBusiness } from "@/app/actions/business";

export const NAV = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/campaigns", label: "Review Campaigns", icon: Megaphone },
  { href: "/reviews", label: "Reviews", icon: MessageSquareText },
  { href: "/promote", label: "Get More Reviews", icon: QrCode },
  { href: "/insights", label: "AI Insights", icon: Lightbulb },
  { href: "/plans", label: "Improvement Plans", icon: ListChecks },
  { href: "/learn", label: "Learn & Improve", icon: BookOpen },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/reports", label: "Monthly Report", icon: FileText },
  { href: "/billing", label: "Billing & Subscription", icon: CreditCard },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;

interface ShellProps {
  businessName: string;
  businessId: string;
  memberships: { business_id: string; name: string; role: string }[];
  userName: string;
  email: string;
  planName: string;
  usage: { used: number; limit: number };
  /** Platform administrator (server-side allowlist). Only shows a link; /admin checks again. */
  isPlatformAdmin?: boolean;
  children: React.ReactNode;
}

function Logo() {
  return (
    <Link href="/dashboard" className="flex items-center gap-2 px-2 font-semibold tracking-tight">
      <span className="grid size-6 place-items-center rounded-md bg-primary text-[11px] font-bold text-primary-foreground">R</span>
      {siteConfig.name}
    </Link>
  );
}

function NavLinks({ onNavigate, admin }: { onNavigate?: () => void; admin?: boolean }) {
  const pathname = usePathname();
  const items = admin ? [...NAV, { href: "/admin", label: "Platform Admin", icon: ShieldCheck }] : NAV;
  return (
    <nav className="grid gap-0.5">
      {items.map(({ href, label, icon: Icon }) => {
        const active = pathname === href || pathname.startsWith(href + "/");
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm text-sidebar-foreground transition-colors hover:bg-sidebar-accent",
              active && "bg-sidebar-accent font-medium text-sidebar-accent-foreground",
            )}
          >
            <Icon className={cn("size-4", active ? "text-primary" : "text-muted-foreground")} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

function SidebarBody({ props, onNavigate }: { props: ShellProps; onNavigate?: () => void }) {
  const pct = props.usage.limit ? Math.min(100, Math.round((props.usage.used / props.usage.limit) * 100)) : 0;
  return (
    <div className="flex h-full flex-col gap-4 p-3">
      <Logo />
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <button className="flex w-full items-center justify-between rounded-md border bg-background px-2.5 py-1.5 text-left text-sm hover:bg-muted">
              <span className="min-w-0">
                <span className="block truncate font-medium">{props.businessName}</span>
                <span className="block text-xs text-muted-foreground">{props.planName} plan</span>
              </span>
              <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
            </button>
          }
        />
        <DropdownMenuContent className="w-56" align="start">
          {/* Base UI requires a label to sit inside a Group, or opening the menu throws. */}
          <DropdownMenuGroup>
            <DropdownMenuLabel>Workspaces</DropdownMenuLabel>
            {props.memberships.map((m) => (
              <DropdownMenuItem key={m.business_id} onClick={() => m.business_id !== props.businessId && switchBusiness(m.business_id)}>
                <span className="truncate">{m.name}</span>
                <span className="ml-auto text-xs capitalize text-muted-foreground">{m.role}</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem render={<Link href="/settings" />}>Business settings</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <NavLinks onNavigate={onNavigate} admin={props.isPlatformAdmin} />

      <div className="mt-auto grid gap-3">
        <Link href="/billing" onClick={onNavigate} className="rounded-md border bg-background p-2.5 text-xs hover:bg-muted">
          <div className="flex justify-between text-muted-foreground">
            <span>Reviews this month</span>
            <span className="tabular-nums text-foreground">
              {props.usage.used} / {props.usage.limit}
            </span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
            <div className={cn("h-full rounded-full", pct >= 100 ? "bg-destructive" : pct >= 80 ? "bg-amber-500" : "bg-primary")} style={{ width: `${pct}%` }} />
          </div>
        </Link>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <button className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-sidebar-accent">
                <span className="grid size-6 place-items-center rounded-full bg-muted text-xs font-medium">{(props.userName || props.email).slice(0, 1).toUpperCase()}</span>
                <span className="min-w-0 flex-1 truncate">{props.userName || props.email}</span>
              </button>
            }
          />
          <DropdownMenuContent className="w-56" align="start">
            <DropdownMenuGroup>
              <DropdownMenuLabel className="truncate">{props.email}</DropdownMenuLabel>
              <DropdownMenuItem render={<Link href="/settings/account" />}>Account</DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => signOut()}>
              <LogOut /> Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}

export function AppShell(props: ShellProps) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 border-r bg-sidebar lg:block">
        <SidebarBody props={props} />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-12 items-center gap-2 border-b bg-background/95 px-3 backdrop-blur lg:hidden">
          <Button variant="ghost" size="icon" aria-label="Open navigation" onClick={() => setOpen(true)}>
            <Menu />
          </Button>
          <span className="truncate text-sm font-medium">{props.businessName}</span>
        </header>
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetContent side="left" className="w-72 bg-sidebar p-0">
            <SheetTitle className="sr-only">Navigation</SheetTitle>
            <SidebarBody props={props} onNavigate={() => setOpen(false)} />
          </SheetContent>
        </Sheet>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8">{props.children}</main>
      </div>
    </div>
  );
}
