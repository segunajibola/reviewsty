/**
 * Centralised server-side feature access. Use in every Server Action / Route
 * Handler that performs a restricted action. (Postgres also enforces review
 * limits, campaign limits and several feature gates independently.)
 */
import "server-only";
import { FEATURES, FEATURE_MIN_PLAN, type FeatureKey } from "@/lib/plans";
import type { ActionState } from "@/lib/action";
import type { Workspace } from "@/lib/auth";

export function featureDenied(feature: FeatureKey): ActionState<never> {
  const plan = FEATURE_MIN_PLAN[feature] === "business" ? "Business" : "Pro";
  return {
    error: `${FEATURES[feature]} is available on the ${plan} plan. Upgrade in Billing to use it.`,
    upgrade: true,
  };
}

/** Returns an ActionState error if the workspace lacks the feature, else null. */
export function checkFeature(ws: Workspace, feature: FeatureKey): ActionState<never> | null {
  return ws.can(feature) ? null : featureDenied(feature);
}

export function checkManager(ws: Workspace): ActionState<never> | null {
  return ws.isManager ? null : { error: "Only the business owner or an admin can do that." };
}

export function usageSummary(ws: Workspace) {
  const { reviews_used, review_limit, resets_at } = ws.entitlements;
  return {
    used: reviews_used,
    limit: review_limit,
    remaining: Math.max(0, review_limit - reviews_used),
    reached: reviews_used >= review_limit,
    resetsAt: resets_at,
    percent: review_limit ? Math.min(100, Math.round((reviews_used / review_limit) * 100)) : 100,
  };
}
