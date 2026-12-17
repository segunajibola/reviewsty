import type { Business } from "@/types/db";

export interface ChecklistInput {
  business: Business;
  campaigns: number;
  reviews: number;
  isManager: boolean;
}

/** Every item is worked out from real data: nothing is ticked just for visiting a page. */
export function checklistItems({ business: b, campaigns, reviews }: ChecklistInput) {
  const onb = b.onboarding ?? {};
  return [
    { key: "profile", done: Boolean(b.description && (b.location || b.contact_phone || b.website)), label: "Complete your business profile", href: "/settings" },
    { key: "campaign", done: campaigns > 0, label: "Create a feedback page", href: "/campaigns/new" },
    { key: "share", done: Boolean(onb.link_copied) || reviews > 0, label: "Copy or share your feedback link", href: "/campaigns" },
    { key: "poster", done: Boolean(onb.poster_downloaded), label: "Download a QR poster for your counter", href: "/promote" },
    { key: "google", done: Boolean(b.google_review_url), label: "Add your Google review link", href: "/settings/google" },
    { key: "templates", done: Boolean(onb.templates_copied), label: "Copy a message to send customers", href: "/promote#templates" },
    { key: "review", done: reviews > 0, label: "Get your first review", href: "/campaigns" },
  ];
}
