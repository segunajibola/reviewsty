import type { Metadata } from "next";
import { requireWorkspace } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { deleteLocation } from "@/app/actions/business";
import { ActionButton } from "@/components/app/action-button";
import { Section, UpgradeCard } from "@/components/app/bits";
import { LocationForm } from "@/components/app/settings-forms";
import type { BusinessLocation } from "@/types/db";

export const metadata: Metadata = { title: "Locations" };

export default async function LocationsPage() {
  const ws = await requireWorkspace();
  const supabase = await createClient();
  const { data } = await supabase.from("business_locations").select("*").eq("business_id", ws.business.id).order("created_at");
  const locations = (data ?? []) as BusinessLocation[];
  const limit = ws.entitlements.location_limit;
  const full = locations.length >= limit;
  return (
    <div className="grid max-w-3xl gap-6">
      <Section title="Locations" description={`Tag campaigns with a branch to compare feedback. ${locations.length} of ${limit} used.`}>
        {locations.length === 0 ? (
          <p className="mb-4 text-sm text-muted-foreground">No locations yet. They&apos;re optional; add one if you have a physical branch.</p>
        ) : (
          <ul className="mb-4 divide-y rounded-lg border">
            {locations.map((l) => (
              <li key={l.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                <div><p className="text-sm font-medium">{l.name}</p>{l.address && <p className="text-xs text-muted-foreground">{l.address}</p>}</div>
                {ws.isManager && (
                  <ActionButton size="sm" variant="ghost" action={deleteLocation.bind(null, l.id)} confirm={{ title: `Remove ${l.name}?`, description: "Campaigns tagged with it keep their reviews but lose the location tag.", confirmLabel: "Remove", destructive: true }}>Remove</ActionButton>
                )}
              </li>
            ))}
          </ul>
        )}
        {ws.isManager && !full && <LocationForm />}
      </Section>
      {full && !ws.can("locations") && <UpgradeCard feature="locations" />}
    </div>
  );
}
