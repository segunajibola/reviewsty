/** Hand-written row types matching supabase/migrations. */

export type Sentiment = "positive" | "neutral" | "negative" | "mixed";
export type Priority = "high" | "medium" | "low";
export type Difficulty = "easy" | "moderate" | "difficult";
export type MemberRole = "owner" | "admin" | "member";
export type ScorecardCategory = "customer_service" | "communication" | "quality" | "pricing_value" | "delivery";

export interface Profile {
  id: string;
  full_name: string | null;
}

export interface Business {
  id: string;
  owner_id: string;
  name: string;
  business_type: string;
  industry: string;
  description: string;
  website: string | null;
  location: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  brand_color: string | null;
  logo_path: string | null;
  onboarded_at: string | null;
  created_at: string;
  // migration 8 (may be undefined until it is applied)
  google_review_url?: string | null;
  checklist_dismissed_at?: string | null;
  onboarding?: Record<string, string>;
  widget_enabled?: boolean;
  widget_token?: string;
  referral_code?: string;
}

export interface BusinessLocation {
  id: string;
  business_id: string;
  name: string;
  address: string | null;
  created_at: string;
}

export interface SubscriptionPlan {
  id: string;
  code: string;
  name: string;
  description: string;
  price_kobo: number;
  currency: string;
  billing_interval: "monthly";
  annual_price_kobo?: number | null;
  paystack_annual_plan_code?: string | null;
  review_limit: number;
  campaign_limit: number | null;
  location_limit: number;
  member_limit: number;
  features: string[];
  paystack_plan_code: string | null;
  is_active: boolean;
  is_default: boolean;
  sort_order: number;
}

export interface Subscription {
  id: string;
  business_id: string;
  plan_id: string;
  status: "active" | "past_due" | "cancelled" | "expired";
  provider: "paystack" | "flutterwave" | "demo" | null;
  provider_customer_code: string | null;
  provider_subscription_code: string | null;
  provider_email_token: string | null;
  current_period_start: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  scheduled_plan_id: string | null;
}

export interface PaymentTransaction {
  id: string;
  business_id: string;
  plan_id: string | null;
  provider: "paystack" | "flutterwave" | "demo";
  reference: string;
  amount_kobo: number;
  currency: string;
  status: "pending" | "success" | "failed" | "abandoned" | "refunded";
  purpose: "subscription" | "renewal";
  billing_interval?: BillingInterval;
  paid_at: string | null;
  verified_at: string | null;
  created_at: string;
}

export interface Campaign {
  id: string;
  business_id: string;
  location_id: string | null;
  name: string;
  slug: string;
  purpose: string;
  description: string;
  thank_you_message: string | null;
  status: "active" | "paused";
  ask_rating: boolean;
  allow_conversation: boolean;
  created_at: string;
  updated_at: string;
}

export interface CampaignQuestion {
  id: string;
  campaign_id: string;
  business_id: string;
  position: number;
  prompt: string;
  kind: "short_text" | "long_text" | "yes_no";
  required: boolean;
}

export interface Review {
  id: string;
  business_id: string;
  campaign_id: string | null;
  location_id: string | null;
  customer_name: string | null;
  rating: number | null;
  content: string;
  mode: "form" | "conversation";
  sentiment: Sentiment | null;
  analysis_status: "pending" | "done" | "failed";
  internal_note: string | null;
  is_archived: boolean;
  share_consent: boolean;
  share_consent_at: string | null;
  created_at: string;
  // migration 8
  language?: LanguageCode;
  input_method?: "text" | "voice";
  attention_status?: "open" | "resolved" | null;
  attention_reason?: string | null;
  resolution_note?: string | null;
  resolved_at?: string | null;
  contact_requested?: boolean;
}

export type LanguageCode = "en" | "pcm" | "yo" | "ig" | "ha";
export type BillingInterval = "monthly" | "yearly";

export interface ReviewShare {
  id: string;
  token: string;
  business_id: string;
  review_id: string;
  quote: string;
  attribution: "first_name" | "anonymous";
  display_name: string | null;
  rating: number | null;
  revoked_at: string | null;
  created_at: string;
}

/** Shape returned by public.public_review_share(). */
export interface PublicReviewShare {
  token: string;
  business_name: string;
  logo_path: string | null;
  brand_color: string | null;
  quote: string;
  display_name: string | null;
  rating: number | null;
  submitted_at: string;
  campaign_slug: string | null;
}

export interface ReviewAnswer {
  id: string;
  review_id: string;
  question_prompt: string;
  question_kind: string;
  position: number;
  answer: string;
}

export interface ConversationMessage {
  role: "assistant" | "customer";
  content: string;
}

export interface TopicTag {
  name: string;
  sentiment: Sentiment;
}

export interface CategoryTag {
  category: ScorecardCategory;
  sentiment: Sentiment;
}

export interface ReviewAnalysis {
  review_id: string;
  business_id: string;
  provider: "openai" | "fallback";
  model: string;
  sentiment: Sentiment;
  confidence: "low" | "medium" | "high";
  summary: string;
  topics: TopicTag[];
  compliments: string[];
  complaints: string[];
  experience_issues: string[];
  opportunities: string[];
  categories: CategoryTag[];
  created_at: string;
}

export interface ReviewResponse {
  id: string;
  review_id: string;
  tone: "professional" | "friendly" | "apologetic" | "appreciative" | "custom";
  content: string;
  source: "ai" | "manual";
  created_at: string;
  updated_at: string;
}

export interface BusinessInsight {
  id: string;
  business_id: string;
  kind: "problem" | "opportunity" | "strength";
  scope: "trend" | "observation";
  title: string;
  explanation: string;
  assumptions: string;
  suggested_next_step: string;
  priority: Priority;
  category: ScorecardCategory | null;
  evidence_count: number;
  status: "open" | "acknowledged" | "resolved" | "dismissed";
  provider: "openai" | "fallback";
  model: string;
  generated_at: string;
  created_at: string;
}

export interface InsightReview {
  insight_id: string;
  review_id: string;
  quote: string | null;
}

export interface RecommendationAction {
  title: string;
  detail: string;
}

export interface ResourceSuggestion {
  type: "article" | "book" | "video" | "course" | "guide" | "tutorial";
  topic: string;
  search_query: string;
  why: string;
}

export interface ImprovementRecommendation {
  id: string;
  business_id: string;
  insight_id: string;
  problem: string;
  why_it_matters: string;
  actions: RecommendationAction[];
  resource_suggestions: ResourceSuggestion[];
  success_metrics: string[];
  priority: Priority;
  difficulty: Difficulty;
  status: "new" | "planned" | "dismissed";
  provider: "openai" | "fallback";
  model: string;
  created_at: string;
}

export type PlanStatus = "not_started" | "in_progress" | "completed" | "cancelled";

export interface ImprovementPlan {
  id: string;
  business_id: string;
  insight_id: string | null;
  recommendation_id: string | null;
  title: string;
  problem: string;
  description: string;
  priority: Priority;
  assignee_name: string | null;
  start_date: string | null;
  target_date: string | null;
  status: PlanStatus;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ImprovementAction {
  id: string;
  plan_id: string;
  business_id: string;
  title: string;
  detail: string;
  position: number;
  source: "ai" | "custom";
  is_done: boolean;
  done_at: string | null;
}

export interface LearningResource {
  id: string;
  business_id: string | null;
  section: "do" | "read" | "watch" | "learn";
  resource_type: "guide" | "article" | "book" | "video" | "course" | "tutorial";
  title: string;
  author: string | null;
  description: string;
  body: string | null;
  url: string | null;
  topics: string[];
  verification: "platform_guide" | "curated" | "search_suggestion";
}

export interface SavedResource {
  id: string;
  business_id: string;
  resource_id: string;
  plan_id: string | null;
  status: "saved" | "completed";
  completed_at: string | null;
}

export interface Testimonial {
  id: string;
  business_id: string;
  review_id: string;
  original_text: string;
  draft_text: string | null;
  final_text: string | null;
  attribution: string | null;
  status: "draft" | "awaiting_approval" | "approved" | "rejected";
  approval_note: string | null;
  approved_at: string | null;
  created_at: string;
  updated_at: string;
}

/** Shape returned by public.business_entitlements(). */
export interface Entitlements {
  plan_code: string;
  plan_name: string;
  features: string[];
  review_limit: number;
  reviews_used: number;
  campaign_limit: number | null;
  active_campaigns: number;
  location_limit: number;
  member_limit: number;
  period_start: string;
  resets_at: string;
  subscription: {
    status: Subscription["status"];
    plan_id: string;
    current_period_end: string | null;
    cancel_at_period_end: boolean;
    scheduled_plan_id: string | null;
    provider: Subscription["provider"];
    recurring: boolean;
    billing_interval?: BillingInterval;
  } | null;
}

/** Shape returned by public.public_campaign(). */
export interface PublicCampaignRow {
  campaign_id: string;
  business_id: string;
  slug: string;
  business_name: string;
  logo_path: string | null;
  brand_color: string | null;
  title: string;
  description: string;
  thank_you_message: string | null;
  ask_rating: boolean;
  conversation_enabled: boolean;
  google_review_url?: string | null;
  voice_enabled?: boolean;
  accepting: boolean;
  limit_reached: boolean;
  questions: { id: string; prompt: string; kind: CampaignQuestion["kind"]; required: boolean }[];
}
