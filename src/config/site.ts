export const siteConfig = {
  name: process.env.NEXT_PUBLIC_APP_NAME || "Reviewsty",
  tagline: "Find out what your customers really think, and what to fix next.",
  description:
    "Get honest feedback from your customers with a simple link, QR code or WhatsApp message. Reviewsty shows you what they love, what bothers them, and simple steps to do better.",
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "",
  /** WhatsApp number in international form, digits only (e.g. 2348012345678). Shows a "Chat on WhatsApp" button when set. */
  supportWhatsapp: (process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP || "").replace(/\D/g, ""),
};
