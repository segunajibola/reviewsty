/**
 * WhatsApp click-to-chat links. Reviewsty never sends messages itself: the
 * link opens WhatsApp with a pre-filled message the owner can edit and send.
 */

/** Nigerian local numbers (0803…) become 234803…; other numbers keep their country code. */
export function toWhatsAppNumber(phone: string) {
  const digits = phone.replace(/[^\d+]/g, "");
  if (digits.startsWith("+")) return digits.slice(1);
  if (digits.startsWith("234")) return digits;
  if (digits.startsWith("0") && digits.length === 11) return "234" + digits.slice(1);
  return digits;
}

export function whatsappLink(phone: string | null, text: string) {
  const base = phone ? `https://wa.me/${toWhatsAppNumber(phone)}` : "https://wa.me/";
  return `${base}?text=${encodeURIComponent(text)}`;
}

export function followUpMessage(opts: { customerName: string | null; businessName: string; negative: boolean }) {
  const first = opts.customerName?.trim().split(/\s+/)[0];
  const hello = first ? `Hello ${first}` : "Hello";
  return opts.negative
    ? `${hello}, this is ${opts.businessName}. Thank you for your honest feedback. We're sorry your experience wasn't good enough, and we'd like to understand what happened and make it right. Is now a good time to talk?`
    : `${hello}, this is ${opts.businessName}. Thank you for your feedback, and for letting us contact you. We'd love to hear a bit more about your experience. Is now a good time?`;
}
