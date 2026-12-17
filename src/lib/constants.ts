import type { Priority, ScorecardCategory, Sentiment } from "@/types/db";

export const BUSINESS_TYPES = [
  { value: "business", label: "Business / company" },
  { value: "freelancer", label: "Freelancer" },
  { value: "consultant", label: "Consultant" },
  { value: "professional", label: "Independent professional" },
  { value: "nonprofit", label: "Non-profit / organisation" },
  { value: "other", label: "Other" },
] as const;

export const INDUSTRIES = [
  "Restaurant & food",
  "Retail & e-commerce",
  "Beauty & wellness",
  "Health & clinic",
  "Education & training",
  "Events & hospitality",
  "Home services",
  "Logistics & delivery",
  "Professional services",
  "Creative & design",
  "Technology & software",
  "Real estate",
  "Automotive",
  "Fitness",
  "Other",
] as const;

export const CAMPAIGN_PURPOSES = [
  { value: "general", label: "General feedback" },
  { value: "post_purchase", label: "After a purchase" },
  { value: "service_quality", label: "Service quality" },
  { value: "product_feedback", label: "Product feedback" },
  { value: "event", label: "Event feedback" },
  { value: "support", label: "Customer support" },
  { value: "other", label: "Other" },
] as const;

export const DEFAULT_QUESTIONS: { prompt: string; kind: "short_text" | "long_text" | "yes_no"; required: boolean }[] = [
  { prompt: "What did you like most about our service?", kind: "long_text", required: false },
  { prompt: "Was there anything we could have done better?", kind: "long_text", required: false },
  { prompt: "Would you recommend us to someone else?", kind: "yes_no", required: false },
  { prompt: "Is there anything else you would like us to know?", kind: "long_text", required: false },
];
/** Shown on the public page when the campaign asks for a rating. */
export const RATING_PROMPT = "How would you rate your experience?";

export const QUESTION_KINDS = [
  { value: "long_text", label: "Paragraph" },
  { value: "short_text", label: "Short answer" },
  { value: "yes_no", label: "Yes / No" },
] as const;

export const SENTIMENT_LABEL: Record<Sentiment, string> = {
  positive: "Positive",
  neutral: "Neutral",
  negative: "Negative",
  mixed: "Mixed",
};

export const PRIORITY_LABEL: Record<Priority, string> = { high: "High", medium: "Medium", low: "Low" };

export const CATEGORY_LABEL: Record<ScorecardCategory, string> = {
  customer_service: "Customer Service",
  communication: "Communication",
  quality: "Product/Service Quality",
  pricing_value: "Pricing and Value",
  delivery: "Delivery/Fulfilment",
};
export const SCORECARD_CATEGORIES = Object.keys(CATEGORY_LABEL) as ScorecardCategory[];

export const LEARNING_TOPICS: Record<string, string> = {
  customer_service: "Customer service",
  communication: "Communication",
  quality: "Quality",
  pricing_value: "Pricing",
  delivery: "Delivery & fulfilment",
  retention: "Customer retention",
  marketing: "Marketing",
  sales: "Sales",
  operations: "Business operations",
  customer_experience: "Customer experience",
};

export const PLAN_STATUS_LABEL = {
  not_started: "Not Started",
  in_progress: "In Progress",
  completed: "Completed",
  cancelled: "Cancelled",
} as const;

/** Below this many data points we show counts but no percentages/scores. */
export const MIN_SAMPLE = 5;

/** Stored with every phone number a customer leaves, as the record of what they agreed to. */
export const CONTACT_CONSENT_TEXT = "I agree that the business may contact me on this number about my feedback.";
