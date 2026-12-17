/**
 * Rule-based fallback used when AI is unavailable (no OPENAI_API_KEY, the plan
 * has no AI analysis, or the AI call failed). It is labelled "basic keyword
 * analysis" in the UI. It never generates text: compliments and complaints
 * are the customer's own sentences, and the summary is left empty.
 */
import type { CategoryTag, ScorecardCategory, Sentiment, TopicTag } from "@/types/db";
import type { RecommendationOutput, ReviewAnalysisOutput } from "@/lib/ai/schemas";

export const FALLBACK_MODEL = "keyword-rules-v1";

const POSITIVE = [
  "excellent", "great", "good", "amazing", "awesome", "love", "loved", "lovely", "fantastic", "perfect", "friendly",
  "helpful", "polite", "professional", "fast", "quick", "prompt", "delicious", "tasty", "fresh", "clean", "recommend",
  "happy", "satisfied", "impressed", "wonderful", "best", "beautiful", "affordable", "reliable", "smooth", "easy",
  "courteous", "kind", "superb", "nice", "enjoyed", "on time", "worth",
];
const NEGATIVE = [
  "bad", "poor", "terrible", "awful", "horrible", "slow", "late", "delay", "delayed", "rude", "dirty", "cold",
  "expensive", "overpriced", "broken", "wrong", "missing", "disappointed", "disappointing", "unhappy", "worst",
  "never", "waited", "waiting", "ignored", "unprofessional", "confusing", "difficult", "hard to", "problem", "issue",
  "complaint", "refund", "damaged", "stale", "bland", "noisy", "careless", "unreliable", "not worth", "too long",
];
const NEGATORS = ["not", "no", "never", "wasn't", "isn't", "didn't", "don't", "hardly", "without"];

const CATEGORY_KEYWORDS: Record<ScorecardCategory, { topic: string; words: string[] }[]> = {
  delivery: [
    { topic: "delivery time", words: ["delivery", "deliver", "delivered", "late", "delay", "arrived", "arrive", "on time", "shipping", "dispatch", "rider", "took long", "too long"] },
    { topic: "order accuracy", words: ["wrong order", "missing", "incomplete", "wrong item"] },
  ],
  communication: [
    { topic: "responsiveness", words: ["respond", "response", "reply", "replied", "call back", "callback", "unanswered", "ignored", "follow up", "follow-up"] },
    { topic: "updates and clarity", words: ["update", "informed", "communicat", "explain", "explained", "clear", "unclear", "confusing"] },
  ],
  customer_service: [
    { topic: "staff attitude", words: ["staff", "rude", "friendly", "polite", "attitude", "courteous", "welcoming", "kind", "unprofessional", "professional"] },
    { topic: "helpfulness", words: ["helpful", "unhelpful", "assist", "support", "service"] },
  ],
  quality: [
    { topic: "product quality", words: ["quality", "broken", "damaged", "durable", "defect", "finish", "fresh", "stale"] },
    { topic: "food quality", words: ["food", "taste", "tasty", "delicious", "bland", "cold food", "meal"] },
    { topic: "workmanship", words: ["work", "job", "workmanship", "result", "results", "neat"] },
  ],
  pricing_value: [
    { topic: "pricing", words: ["price", "pricing", "expensive", "overpriced", "cheap", "cost", "costly", "affordable", "value", "worth", "charge"] },
  ],
};

function includesWord(text: string, w: string) {
  if (w.includes(" ") || w.endsWith("communicat")) return text.includes(w);
  return new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(text);
}

export function sentencePolarity(sentence: string): number {
  const s = sentence.toLowerCase();
  const words = s.split(/\s+/);
  let score = 0;
  for (const w of POSITIVE) {
    if (includesWord(s, w)) {
      const idx = words.findIndex((x) => x.replace(/[^a-z']/g, "") === w.split(" ")[0]);
      const negated = idx > 0 && words.slice(Math.max(0, idx - 3), idx).some((x) => NEGATORS.includes(x.replace(/[^a-z']/g, "")));
      score += negated ? -1 : 1;
    }
  }
  for (const w of NEGATIVE) if (includesWord(s, w)) score -= 1;
  return score;
}

export function splitSentences(text: string) {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 3);
}

function toSentiment(score: number): Sentiment {
  return score > 0 ? "positive" : score < 0 ? "negative" : "neutral";
}

/** Keyword lists are English (they also catch much Nigerian Pidgin). */
const LANGUAGE_NAMES: Record<string, string> = { yo: "Yoruba", ig: "Igbo", ha: "Hausa" };
const KEYWORD_LANGUAGES = new Set(["en", "pcm"]);

export function fallbackAnalysis(content: string, rating: number | null, language: string = "en"): ReviewAnalysisOutput {
  // Questions from the form are stored with the answers; analyse answer lines only.
  // For Yoruba, Igbo and Hausa the English keyword lists would guess wrongly, so
  // only the star rating is used and the summary says so.
  const keywords = KEYWORD_LANGUAGES.has(language);
  const sentences = keywords ? splitSentences(content).filter((s) => !/\?$/.test(s)) : [];
  let pos = 0;
  let neg = 0;
  const compliments: string[] = [];
  const complaints: string[] = [];
  const topics = new Map<string, TopicTag>();
  const categories = new Map<ScorecardCategory, { p: number; n: number }>();

  for (const sentence of sentences) {
    const pol = sentencePolarity(sentence);
    if (pol > 0) {
      pos++;
      compliments.push(sentence.slice(0, 300));
    } else if (pol < 0) {
      neg++;
      complaints.push(sentence.slice(0, 300));
    }
    const lower = sentence.toLowerCase();
    for (const [cat, groups] of Object.entries(CATEGORY_KEYWORDS) as [ScorecardCategory, (typeof CATEGORY_KEYWORDS)[ScorecardCategory]][]) {
      for (const g of groups) {
        if (g.words.some((w) => includesWord(lower, w))) {
          const sent = toSentiment(pol);
          const prev = topics.get(g.topic);
          topics.set(g.topic, { name: g.topic, sentiment: prev && prev.sentiment !== sent ? "mixed" : sent });
          const c = categories.get(cat) ?? { p: 0, n: 0 };
          if (pol > 0) c.p++;
          if (pol < 0) c.n++;
          categories.set(cat, c);
        }
      }
    }
  }

  // Rating is a strong signal when present.
  if (rating) {
    if (rating >= 4) pos += 2;
    if (rating <= 2) neg += 2;
  }
  let sentiment: Sentiment;
  if (pos > 0 && neg > 0 && Math.min(pos, neg) / Math.max(pos, neg) >= 0.5) sentiment = "mixed";
  else if (pos > neg) sentiment = "positive";
  else if (neg > pos) sentiment = "negative";
  else sentiment = "neutral";

  const cats: CategoryTag[] = [...categories.entries()].map(([category, c]) => ({
    category,
    sentiment: c.p && c.n ? "mixed" : c.p ? "positive" : c.n ? "negative" : "neutral",
  }));

  return {
    sentiment,
    confidence: "low",
    summary: keywords
      ? ""
      : `Written in ${LANGUAGE_NAMES[language] ?? "another language"}. The automatic (rule-based) check can't read this language, so only the star rating was used. Read the customer's words directly.`,
    topics: [...topics.values()],
    compliments: compliments.slice(0, 6),
    complaints: complaints.slice(0, 6),
    experience_issues: [],
    opportunities: [],
    categories: cats,
  };
}

// ----------------------------------------------------------------- playbooks
/**
 * Pre-written improvement playbooks (original platform guidance) used when an
 * AI recommendation can't be generated. Clearly labelled in the UI.
 */
export const PLAYBOOKS: Record<ScorecardCategory | "general", Omit<RecommendationOutput, "priority" | "problem">> = {
  delivery: {
    why_it_matters: "Late or unreliable delivery can make customers less likely to order again and may lead to more complaints and refund requests.",
    actions: [
      { title: "Promise a realistic delivery window", detail: "State the delivery time before payment and add a small buffer so you can beat it." },
      { title: "Send dispatch updates", detail: "Message customers when the order leaves and immediately if there is a delay." },
      { title: "Find the slowest step", detail: "For two weeks, note when each order is received, prepared, dispatched and delivered." },
      { title: "Agree standards with riders or couriers", detail: "Set expected pick-up and delivery times and review late deliveries weekly." },
    ],
    resource_suggestions: [
      { type: "video", topic: "Small-business delivery operations", search_query: "small business delivery operations tips", why: "Practical ways to speed up fulfilment." },
      { type: "article", topic: "Setting customer delivery expectations", search_query: "how to set customer delivery expectations", why: "Reduce surprises that cause complaints." },
    ],
    success_metrics: ["Share of orders delivered within the promised window", "Number of 'where is my order?' messages per week", "Delivery complaints in reviews per month"],
    difficulty: "moderate",
  },
  communication: {
    why_it_matters: "Slow or unclear communication can reduce customer confidence and make customers less likely to complete a purchase or return.",
    actions: [
      { title: "Set a response-time target", detail: "For example, reply to every enquiry within 2 working hours." },
      { title: "Prepare saved replies", detail: "Write answers to your 10 most common questions and save them as quick replies." },
      { title: "Assign responsibility", detail: "Name one person to check and answer messages at fixed times each day." },
      { title: "Track open enquiries", detail: "Keep a simple list of unanswered messages and clear it daily." },
    ],
    resource_suggestions: [
      { type: "article", topic: "Customer communication for small businesses", search_query: "customer communication best practices small business", why: "Clear, consistent messaging." },
      { type: "course", topic: "Business communication skills", search_query: "business communication skills course", why: "Improve written and spoken communication." },
    ],
    success_metrics: ["Average time to first reply", "Unresolved enquiries at the end of each week", "Communication complaints in reviews"],
    difficulty: "easy",
  },
  customer_service: {
    why_it_matters: "How customers are treated shapes whether they return and what they tell others about the business.",
    actions: [
      { title: "Agree service standards", detail: "Write 5 simple standards (greeting, tone, follow-up) and share them with everyone who serves customers." },
      { title: "Review difficult interactions", detail: "Discuss one real complaint each week and agree how it should have been handled." },
      { title: "Empower quick fixes", detail: "Decide which small problems staff can fix on the spot without asking a manager." },
    ],
    resource_suggestions: [
      { type: "video", topic: "Customer service skills training", search_query: "customer service skills training", why: "Practical techniques for frontline staff." },
      { type: "book", topic: "Hospitality and customer service mindset", search_query: "best books on customer service hospitality", why: "Build a service culture." },
    ],
    success_metrics: ["Customer service mentions that are negative vs positive", "Number of escalated complaints", "Average rating month by month"],
    difficulty: "moderate",
  },
  quality: {
    why_it_matters: "Inconsistent quality can damage trust quickly and lead to returns, refunds and negative word of mouth.",
    actions: [
      { title: "Create a pre-handover checklist", detail: "List the 5-10 things that most often go wrong and check them before every delivery or completion." },
      { title: "Spot-check regularly", detail: "Inspect a sample of work or products each week against the checklist." },
      { title: "Fix the root cause", detail: "For each quality complaint, ask 'why' until you reach something you can change." },
    ],
    resource_suggestions: [
      { type: "article", topic: "Quality control for small businesses", search_query: "quality control checklist small business", why: "Simple quality systems." },
      { type: "video", topic: "Root cause analysis (5 whys)", search_query: "5 whys root cause analysis example", why: "Find what really causes problems." },
    ],
    success_metrics: ["Quality complaints per month", "Number of re-dos, returns or refunds", "Checklist completion rate"],
    difficulty: "moderate",
  },
  pricing_value: {
    why_it_matters: "When customers question the price, they may be unsure about the value. This can reduce conversions and repeat purchases.",
    actions: [
      { title: "Make the value visible", detail: "List what is included in your price on quotes, menus and price lists." },
      { title: "Compare like with like", detail: "Note what customers compare you with and how your offer differs." },
      { title: "Offer a simpler option", detail: "Consider a smaller or basic option rather than discounting your main offer." },
    ],
    resource_suggestions: [
      { type: "course", topic: "Pricing strategy", search_query: "pricing strategy for small business course", why: "Price based on value." },
      { type: "article", topic: "Communicating value to customers", search_query: "how to communicate value to customers pricing", why: "Explain why your price is fair." },
    ],
    success_metrics: ["Pricing complaints per month", "Quote-to-sale conversion rate", "Average order value"],
    difficulty: "moderate",
  },
  general: {
    why_it_matters: "Recurring feedback points to the parts of the experience that matter most to customers.",
    actions: [
      { title: "Confirm the issue", detail: "Read the related feedback and talk to a few customers to understand it better." },
      { title: "Pick one change", detail: "Choose the smallest change that would address the issue and assign an owner." },
      { title: "Review in four weeks", detail: "Check new feedback to see whether the issue is mentioned less." },
    ],
    resource_suggestions: [
      { type: "article", topic: "Acting on customer feedback", search_query: "how to act on customer feedback small business", why: "Turn feedback into improvements." },
      { type: "video", topic: "Customer experience improvement", search_query: "improve customer experience small business", why: "Practical examples." },
    ],
    success_metrics: ["Mentions of this issue in new feedback", "Average rating month by month"],
    difficulty: "easy",
  },
};

export const CATEGORY_PROBLEM_TITLE: Record<ScorecardCategory, string> = {
  delivery: "Customers mention problems with delivery or fulfilment",
  communication: "Customers mention problems with communication",
  customer_service: "Customers mention problems with customer service",
  quality: "Customers mention problems with product or service quality",
  pricing_value: "Customers mention concerns about pricing or value",
};

export const CATEGORY_STRENGTH_TITLE: Record<ScorecardCategory, string> = {
  delivery: "Customers praise delivery or fulfilment",
  communication: "Customers praise communication",
  customer_service: "Customers praise customer service",
  quality: "Customers praise product or service quality",
  pricing_value: "Customers feel they get good value",
};
