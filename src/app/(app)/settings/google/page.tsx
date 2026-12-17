import type { Metadata } from "next";
import { growthReady, requireWorkspace } from "@/lib/auth";
import { MigrationNotice, Section } from "@/components/app/bits";
import { GoogleLinkForm } from "@/components/app/growth-forms";

export const metadata: Metadata = { title: "Google reviews" };

export default async function GoogleSettingsPage() {
  const ws = await requireWorkspace();
  if (!growthReady(ws)) return <MigrationNotice />;
  return (
    <div className="grid max-w-2xl gap-6">
      <Section title="Google review button" description={ws.isManager ? "Invite customers to also post a public review on Google." : "Only the owner or an admin can change this."}>
        <div className="grid gap-5">
          <GoogleLinkForm initial={ws.business.google_review_url ?? ""} disabled={!ws.isManager} />
          <div className="rounded-lg bg-muted/50 p-3 text-sm">
            <p className="font-medium">How it works</p>
            <ul className="mt-1.5 list-disc space-y-1 pl-5 text-muted-foreground">
              <li>After a customer sends feedback, the thank-you screen shows &ldquo;Also leave us a Google review&rdquo;.</li>
              <li>
                <strong className="text-foreground">Every customer sees it</strong>, whatever rating or comment they gave. Reviewsty never hides it from
                unhappy customers: that practice (&ldquo;review gating&rdquo;) is against Google&apos;s rules and can get reviews removed.
              </li>
              <li>Their private feedback to you is saved first. Posting on Google is optional and separate.</li>
            </ul>
          </div>
          <div className="text-sm">
            <p className="font-medium">Where to find your link</p>
            <ol className="mt-1.5 list-decimal space-y-1 pl-5 text-muted-foreground">
              <li>Search for your business name on Google while signed in to the account that manages it.</li>
              <li>In your Business Profile, choose <em>Ask for reviews</em> (or <em>Share review form</em>).</li>
              <li>Copy the link (it usually looks like https://g.page/r/…/review) and paste it above.</li>
            </ol>
          </div>
        </div>
      </Section>
    </div>
  );
}
