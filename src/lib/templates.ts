/**
 * Ready-made messages that invite customers to give feedback. Every template
 * asks for HONEST feedback (good or bad), never only positive reviews, and
 * never offers a reward for a review. Client-safe.
 */
export type TemplateChannel = "whatsapp" | "sms" | "email";
export type TemplateMoment = "after_purchase" | "after_service";
export type TemplateIndustry = "general" | "restaurant" | "salon" | "freelancer";

export interface MessageTemplate {
  id: string;
  channel: TemplateChannel;
  moment: TemplateMoment;
  industry: TemplateIndustry;
  title: string;
  subject?: (b: string) => string;
  body: (b: string, link: string) => string;
}

export const CHANNEL_LABEL: Record<TemplateChannel, string> = { whatsapp: "WhatsApp", sms: "SMS", email: "Email" };
export const MOMENT_LABEL: Record<TemplateMoment, string> = { after_purchase: "After a purchase", after_service: "After a service" };
export const INDUSTRY_LABEL: Record<TemplateIndustry, string> = { general: "Any business", restaurant: "Restaurant & food", salon: "Salon & beauty", freelancer: "Freelancer" };

export const TEMPLATES: MessageTemplate[] = [
  {
    id: "wa-purchase",
    channel: "whatsapp",
    moment: "after_purchase",
    industry: "general",
    title: "Thank you for your order",
    body: (b, l) => `Hello! Thank you for buying from ${b} 🙏\n\nHow was everything? We'd really like your honest feedback, good or bad. It takes less than a minute:\n${l}`,
  },
  {
    id: "wa-service",
    channel: "whatsapp",
    moment: "after_service",
    industry: "general",
    title: "How did we do?",
    body: (b, l) => `Hi, thank you for choosing ${b} today.\n\nCould you tell us how we did? Your honest answer helps us improve:\n${l}\n\nIt takes less than a minute.`,
  },
  {
    id: "sms-purchase",
    channel: "sms",
    moment: "after_purchase",
    industry: "general",
    title: "Short order follow-up",
    body: (b, l) => `Thanks for your order from ${b}. How was it? Tell us honestly (1 min): ${l}`,
  },
  {
    id: "sms-service",
    channel: "sms",
    moment: "after_service",
    industry: "general",
    title: "Short service follow-up",
    body: (b, l) => `Thank you for visiting ${b}. How did we do? Honest feedback welcome: ${l}`,
  },
  {
    id: "email-purchase",
    channel: "email",
    moment: "after_purchase",
    industry: "general",
    title: "Order feedback email",
    subject: (b) => `How was your order from ${b}?`,
    body: (b, l) =>
      `Hello,\n\nThank you for your recent order from ${b}.\n\nWe'd love to know how it went, including anything we could do better. It takes less than a minute:\n${l}\n\nYour feedback comes straight to us and helps us improve.\n\nThank you,\n${b}`,
  },
  {
    id: "email-service",
    channel: "email",
    moment: "after_service",
    industry: "general",
    title: "Service feedback email",
    subject: (b) => `Quick question from ${b}`,
    body: (b, l) =>
      `Hello,\n\nThank you for choosing ${b}. How was your experience with us?\n\nPlease share your honest feedback here (less than a minute):\n${l}\n\nIf anything wasn't right, tell us. We read every response.\n\nBest regards,\n${b}`,
  },
  {
    id: "wa-restaurant",
    channel: "whatsapp",
    moment: "after_purchase",
    industry: "restaurant",
    title: "After a meal or delivery",
    body: (b, l) => `Hello! Thank you for eating with ${b} 🍽️\n\nHow was the food, and how was the service or delivery? Please tell us honestly. It takes less than a minute:\n${l}`,
  },
  {
    id: "sms-restaurant",
    channel: "sms",
    moment: "after_purchase",
    industry: "restaurant",
    title: "Food order SMS",
    body: (b, l) => `${b}: how was your food today? Tell us honestly in 1 minute: ${l}`,
  },
  {
    id: "wa-salon",
    channel: "whatsapp",
    moment: "after_service",
    industry: "salon",
    title: "After an appointment",
    body: (b, l) => `Hi lovely, thank you for coming to ${b} today 💇🏾‍♀️\n\nHow do you feel about your hair/treatment, and how was your time with us? Your honest feedback helps us serve you better:\n${l}`,
  },
  {
    id: "sms-salon",
    channel: "sms",
    moment: "after_service",
    industry: "salon",
    title: "Appointment SMS",
    body: (b, l) => `Thanks for visiting ${b}! How was your appointment? Honest feedback (1 min): ${l}`,
  },
  {
    id: "wa-freelancer",
    channel: "whatsapp",
    moment: "after_service",
    industry: "freelancer",
    title: "After delivering a project",
    body: (b, l) => `Hello! Thank you for working with me (${b}).\n\nNow that the project is done, could you share how it went for you, including anything I could do better next time?\n${l}\n\nIt takes about a minute. Thank you!`,
  },
  {
    id: "email-freelancer",
    channel: "email",
    moment: "after_service",
    industry: "freelancer",
    title: "Project wrap-up email",
    subject: () => `How was working together?`,
    body: (b, l) =>
      `Hello,\n\nThank you again for trusting me with your project. I'm always trying to improve how I work with clients, so I'd value your honest feedback on communication, quality and timing:\n${l}\n\nIt takes about a minute.\n\nThank you,\n${b}`,
  },
];

export function smsLength(text: string) {
  return text.length;
}
