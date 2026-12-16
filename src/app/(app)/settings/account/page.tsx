import type { Metadata } from "next";
import Link from "next/link";
import { requireWorkspace } from "@/lib/auth";
import { signOut } from "@/app/actions/auth";
import { buttonVariants } from "@/components/ui/button";
import { Section } from "@/components/app/bits";
import { ProfileForm } from "@/components/app/settings-forms";

export const metadata: Metadata = { title: "Your account" };

export default async function AccountPage() {
  const ws = await requireWorkspace();
  return (
    <div className="grid max-w-2xl gap-6">
      <Section title="Profile"><ProfileForm fullName={ws.profile?.full_name ?? ""} email={ws.email} /></Section>
      <Section title="Password" description="We'll email you a secure link to set a new password.">
        <Link href="/forgot-password" className={buttonVariants({ variant: "outline", size: "sm" })}>Reset password</Link>
      </Section>
      <Section title="Sign out">
        <form action={signOut}><button type="submit" className={buttonVariants({ variant: "outline", size: "sm" })}>Sign out</button></form>
      </Section>
    </div>
  );
}
