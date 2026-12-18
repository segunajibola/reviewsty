/**
 * Feature keys stored in subscription_plans.features. Client-safe: used for
 * labels and upgrade prompts only. Enforcement happens on the server
 * (src/lib/entitlements.ts) and in Postgres (RLS / triggers / RPCs).
 */
export const FEATURES = {
  basic_analytics: "Basic analytics",
  advanced_analytics: "Complaint, compliment and campaign analytics",
  ai_conversation: "AI conversational review collection",
  ai_analysis: "AI sentiment analysis",
  ai_summaries: "AI review summaries",
  ai_responses: "AI response generator",
  insights: "AI business insights",
  recommendations: "Improvement recommendations",
  learning: "Learning resources",
  improvement_plans: "Improvement action tracking",
  testimonials: "Testimonial management",
  review_sharing: "Share reviews to social media",
  export: "Review export (CSV)",
  advanced_insights: "Advanced AI insights",
  scorecard: "Business improvement scorecard",
  trends: "Historical trend analysis",
  branding: "Custom branding",
  team: "Team members",
  locations: "Multiple business locations",
  priority_support: "Priority support",
  voice_reviews: "Voice-note reviews",
  staff_mentions: "Staff mention insights",
} as const;

export type FeatureKey = keyof typeof FEATURES;

/** Cheapest plan that includes a feature (for upgrade prompts). */
export const FEATURE_MIN_PLAN: Record<FeatureKey, "free" | "pro" | "business"> = {
  basic_analytics: "free",
  advanced_analytics: "pro",
  ai_conversation: "pro",
  ai_analysis: "pro",
  ai_summaries: "pro",
  ai_responses: "pro",
  insights: "pro",
  recommendations: "pro",
  learning: "pro",
  improvement_plans: "pro",
  testimonials: "pro",
  review_sharing: "free",
  export: "pro",
  advanced_insights: "business",
  scorecard: "business",
  trends: "business",
  branding: "business",
  team: "business",
  locations: "business",
  priority_support: "business",
  voice_reviews: "business",
  staff_mentions: "business",
};

export function hasFeature(features: readonly string[] | undefined, key: FeatureKey) {
  return !!features?.includes(key);
}

export function formatNaira(kobo: number) {
  const naira = kobo / 100;
  return "₦" + naira.toLocaleString("en-NG", { maximumFractionDigits: naira % 1 === 0 ? 0 : 2 });
}
