/**
 * Zod schemas shared by client forms (React Hook Form) and Server Actions.
 * Server Actions ALWAYS re-validate; client validation is for UX only.
 */
import { z } from "zod";

const trimmed = (max: number) => z.string().trim().max(max, `Keep it under ${max} characters`);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Keep it under ${max} characters`)
    .optional()
    .transform((v) => (v ? v : undefined));

export type FieldErrors = Record<string, string[] | undefined>;
export function fieldErrors(error: z.ZodError): FieldErrors {
  return z.flattenError(error).fieldErrors as FieldErrors;
}

// ----------------------------------------------------------------- auth
export const loginSchema = z.object({
  email: z.email("Enter a valid email address").trim().toLowerCase(),
  password: z.string().min(1, "Enter your password"),
});

export const registerSchema = z.object({
  full_name: trimmed(120).min(2, "Enter your name"),
  email: z.email("Enter a valid email address").trim().toLowerCase(),
  password: z.string().min(8, "Use at least 8 characters").max(72, "Use at most 72 characters"),
});

export const forgotSchema = z.object({ email: z.email("Enter a valid email address").trim().toLowerCase() });

export const resetSchema = z
  .object({
    password: z.string().min(8, "Use at least 8 characters").max(72),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: "Passwords don't match", path: ["confirm"] });

// ----------------------------------------------------------------- business
const websiteSchema = z
  .string()
  .trim()
  .max(300)
  .optional()
  .transform((v) => (v ? (/^https?:\/\//i.test(v) ? v : `https://${v}`) : undefined))
  .refine((v) => !v || /^https?:\/\/[^\s.]+\.[^\s]+$/i.test(v), "Enter a valid website address");

export const businessSchema = z.object({
  name: trimmed(120).min(2, "Enter your business or professional name"),
  business_type: z.enum(["business", "freelancer", "consultant", "professional", "nonprofit", "other"], {
    error: "Choose what best describes you",
  }),
  industry: trimmed(60).min(2, "Choose an industry"),
  description: trimmed(1000).default(""),
  website: websiteSchema,
  location: optionalText(160),
  contact_email: z
    .string()
    .trim()
    .max(200)
    .optional()
    .transform((v) => (v ? v : undefined))
    .refine((v) => !v || z.email().safeParse(v).success, "Enter a valid email address"),
  contact_phone: optionalText(40),
});
export type BusinessInput = z.input<typeof businessSchema>;

export const brandingSchema = z.object({
  brand_color: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v.toLowerCase() : undefined))
    .refine((v) => !v || /^#[0-9a-f]{6}$/.test(v), "Use a hex colour like #4f46e5"),
});

export const locationSchema = z.object({
  name: trimmed(120).min(2, "Enter a location name"),
  address: optionalText(300),
});

export const profileSchema = z.object({ full_name: trimmed(120).min(2, "Enter your name") });

// ----------------------------------------------------------------- campaigns
export const questionSchema = z.object({
  id: z.string().uuid().optional(),
  prompt: trimmed(300).min(3, "Write the question"),
  kind: z.enum(["short_text", "long_text", "yes_no"]),
  required: z.boolean(),
});

export const campaignSchema = z.object({
  name: trimmed(120).min(2, "Give the campaign a name"),
  purpose: z.enum(["general", "post_purchase", "service_quality", "product_feedback", "event", "support", "other"]),
  description: trimmed(600).default(""),
  thank_you_message: optionalText(400),
  ask_rating: z.boolean(),
  allow_conversation: z.boolean(),
  status: z.enum(["active", "paused"]),
  location_id: z
    .string()
    .optional()
    .transform((v) => (v ? v : undefined))
    .refine((v) => !v || z.uuid().safeParse(v).success, "Invalid location"),
  questions: z.array(questionSchema).max(10, "Use at most 10 questions"),
});
export type CampaignInput = z.input<typeof campaignSchema>;

// ----------------------------------------------------------------- public submission
export const conversationMessageSchema = z.object({
  role: z.enum(["assistant", "customer"]),
  content: z.string().trim().min(1).max(2000),
});

export const publicSubmissionSchema = z.object({
  submission_id: z.uuid(),
  mode: z.enum(["form", "conversation"]),
  customer_name: z.string().trim().max(80).optional(),
  rating: z.number().int().min(1).max(5).optional(),
  answers: z
    .array(z.object({ question_id: z.uuid(), answer: z.string().trim().max(2000) }))
    .max(20)
    .default([]),
  conversation: z.array(conversationMessageSchema).max(10).optional(),
  /** HMAC over the transcript issued by the conversation API. */
  conversation_sig: z.string().max(200).optional(),
  /** The customer agreed to their feedback being shared publicly (first name only). */
  share_consent: z.boolean().optional(),
  /** Honeypot: real people never fill this. */
  website: z.string().max(0).optional(),
  source: z.enum(["link", "qr", "whatsapp"]).optional(),
  /** Language the customer used on the page. Their words are stored as written. */
  language: z.enum(["en", "pcm", "yo", "ig", "ha"]).optional(),
  /** The text was dictated as a voice note and transcribed (customer reviewed it). */
  input_method: z.enum(["text", "voice"]).optional(),
  /** Optional: customer asks to be contacted about their experience. */
  contact: z
    .object({ phone: z.string().trim().transform((v) => v.replace(/[\s()-]/g, "")).pipe(z.string().regex(/^\+?[0-9]{7,15}$/, "Enter a valid phone number")), consent: z.literal(true) })
    .optional(),
});
export type PublicSubmission = z.infer<typeof publicSubmissionSchema>;

export const conversationTurnSchema = z.object({
  rating: z.number().int().min(1).max(5).optional(),
  messages: z.array(conversationMessageSchema).min(1).max(9),
  sig: z.string().max(200).optional(),
  language: z.enum(["en", "pcm", "yo", "ig", "ha"]).optional(),
});

// ----------------------------------------------------------------- improvement plans
const dateString = z
  .string()
  .optional()
  .transform((v) => (v ? v : undefined))
  .refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), "Use a valid date");

export const planSchema = z
  .object({
    title: trimmed(160).min(3, "Give the plan a title"),
    problem: trimmed(1000).default(""),
    description: trimmed(3000).default(""),
    priority: z.enum(["high", "medium", "low"]),
    assignee_name: optionalText(80),
    start_date: dateString,
    target_date: dateString,
    status: z.enum(["not_started", "in_progress", "completed", "cancelled"]),
  })
  .refine((v) => !v.start_date || !v.target_date || v.target_date >= v.start_date, {
    message: "Target date must be after the start date",
    path: ["target_date"],
  });
export type PlanInput = z.input<typeof planSchema>;

export const actionSchema = z.object({
  title: trimmed(200).min(2, "Describe the action"),
  detail: trimmed(1000).default(""),
});

// ----------------------------------------------------------------- reviews
export const responseToneSchema = z.enum(["professional", "friendly", "apologetic", "appreciative"]);
export const responseSaveSchema = z.object({
  review_id: z.uuid(),
  tone: z.enum(["professional", "friendly", "apologetic", "appreciative", "custom"]),
  content: trimmed(3000).min(1, "Write a response"),
  source: z.enum(["ai", "manual"]),
});

export const shareSchema = z.object({
  quote: z.string().trim().min(3, "Choose at least a few words").max(600, "Keep it under 600 characters"),
  attribution: z.enum(["first_name", "anonymous"]),
});
export type ShareInput = z.input<typeof shareSchema>;

export const testimonialUpdateSchema = z.object({
  id: z.uuid(),
  final_text: trimmed(2000).optional(),
  attribution: optionalText(120),
  status: z.enum(["draft", "awaiting_approval", "approved", "rejected"]),
  approval_note: optionalText(500),
});

// ----------------------------------------------------------------- Google review link
const GOOGLE_HOST = /(^|\.)(google\.com|google\.com\.ng|g\.page|goo\.gl|g\.co)$/i;

export const googleUrlSchema = z
  .string()
  .trim()
  .max(500, "That link is too long.")
  .transform((v) => v || null)
  .refine((v) => {
    if (!v) return true;
    try {
      const u = new URL(v);
      return u.protocol === "https:" && GOOGLE_HOST.test(u.hostname);
    } catch {
      return false;
    }
  }, "Paste the review link from your Google Business Profile (it starts with https:// and is a google.com, g.page or goo.gl address).");

