import { requireWorkspace } from "@/lib/auth";
import { isPlatformAdminEmail } from "@/lib/admin";
import { AppShell } from "@/components/app/app-shell";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ws = await requireWorkspace();
  return (
    <AppShell
      businessName={ws.business.name}
      businessId={ws.business.id}
      memberships={ws.memberships}
      userName={ws.profile?.full_name ?? ""}
      email={ws.email}
      planName={ws.entitlements.plan_name}
      usage={{ used: ws.entitlements.reviews_used, limit: ws.entitlements.review_limit }}
      isPlatformAdmin={isPlatformAdminEmail(ws.email)}
    >
      {children}
    </AppShell>
  );
}
