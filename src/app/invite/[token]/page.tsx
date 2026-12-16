import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { buttonVariants } from "@/components/ui/button";
import { AcceptInvite } from "./accept";

export const metadata: Metadata = { title: "Join workspace" };

export default async function InvitePage({ params }: PageProps<"/invite/[token]">) {
  const { token } = await params;
  const user = await requireUser(`/invite/${token}`);
  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/40 px-4">
      <div className="w-full max-w-sm rounded-xl border bg-card p-6 text-center">
        <h1 className="text-lg font-semibold">You&apos;ve been invited to a workspace</h1>
        <p className="mt-1 text-sm text-muted-foreground">Signed in as {user.email}. Accept to join as a team member.</p>
        <div className="mt-5 flex justify-center gap-2">
          <Link href="/dashboard" className={buttonVariants({ variant: "outline" })}>Not now</Link>
          <AcceptInvite token={token} />
        </div>
      </div>
    </div>
  );
}
