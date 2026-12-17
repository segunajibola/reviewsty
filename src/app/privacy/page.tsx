import type { Metadata } from "next";
import Link from "next/link";
import { siteConfig } from "@/config/site";
import { ContactLine, LegalPage } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: `How ${siteConfig.name} collects, uses and protects personal data.`,
};

export default function PrivacyPage() {
  const name = siteConfig.name;
  return (
    <LegalPage title="Privacy Policy" updated="18 December 2026">
      <p>
        This policy explains what personal data {name} (&ldquo;we&rdquo;, &ldquo;us&rdquo;) collects, why, who we share it with, and the
        choices you have. It is written to meet the Nigeria Data Protection Act 2023 (NDPA). It covers two groups of people:
      </p>
      <ul>
        <li><strong>Business users</strong>: people who create a {name} account to collect feedback for their business.</li>
        <li><strong>Customers</strong>: people who leave feedback on a business&apos;s {name} feedback page, for example after scanning a QR code.</li>
      </ul>

      <h2>1. Our role</h2>
      <p>
        For business user accounts, we decide how the data is used, so we are the <strong>data controller</strong>.
      </p>
      <p>
        For customer feedback, the business that asked for the feedback is the data controller. We process that feedback{" "}
        <strong>on the business&apos;s behalf</strong> and on its instructions, as a <strong>data processor</strong>. If you left
        feedback and want to access or delete it, you can contact the business directly or contact us and we will pass your request on.
      </p>

      <h2>2. What we collect</h2>
      <h3>From business users</h3>
      <ul>
        <li>Account details: your name, email address and password. Passwords are stored only in hashed form by our authentication provider.</li>
        <li>Business details you enter: business name, type, location, website, contact email and phone number, logo and brand colour.</li>
        <li>Team details: the email addresses of people you invite to your business.</li>
        <li>
          Billing details: your plan, billing period, payment references and status. Card payments are handled by Paystack. We never
          see or store your full card number.
        </li>
        <li>Alert settings: if you turn on browser alerts, your browser&apos;s push subscription details.</li>
      </ul>
      <h3>From customers who leave feedback</h3>
      <ul>
        <li>Your star rating and the feedback you write or dictate, and the language you used.</li>
        <li>Your name, only if you choose to give it.</li>
        <li>
          Your phone number, only if you ask the business to contact you about your experience and tick the consent box. It is shared
          only with that business.
        </li>
        <li>Whether you agreed to your feedback being shared publicly. If you agree, only your first name is shown with it.</li>
        <li>
          <strong>Voice notes:</strong> if you record a voice note, the audio is sent to our AI provider to be turned into text. We do
          not store the recording. You can check and edit the text before sending it.
        </li>
      </ul>
      <h3>Technical data</h3>
      <ul>
        <li>
          To prevent spam and abuse, we combine your IP address and browser details into a one-way coded value (a hash). We store
          the hash, not your IP address.
        </li>
        <li>Our hosting providers keep standard server logs (such as IP address and time of request) for security and reliability.</li>
      </ul>

      <h2>3. Cookies and similar technology</h2>
      <p>
        We use only <strong>essential cookies</strong> to keep business users signed in. We do not use advertising or tracking
        cookies, and we do not run third-party analytics. The feedback page may save an unfinished draft in your browser&apos;s
        local storage so you don&apos;t lose it if the page reloads. The draft is cleared when you send your feedback.
      </p>

      <h2>4. How we use data, and our lawful basis</h2>
      <ul>
        <li><strong>To provide the service</strong> (accounts, feedback pages, dashboards, reports, alerts): performance of our contract with you.</li>
        <li>
          <strong>To analyse feedback with AI</strong> (sorting good and bad feedback, finding common issues, suggesting replies and
          improvements): performance of our contract with the business.
        </li>
        <li><strong>To take payments and keep records</strong>: performance of contract and our legal obligations.</li>
        <li><strong>To prevent spam, fraud and abuse, and keep the service secure</strong>: our legitimate interests.</li>
        <li>
          <strong>To contact a customer who asked to be contacted, or to share feedback publicly</strong>: your consent, which you can
          withdraw at any time.
        </li>
        <li><strong>To send service emails</strong> (sign-up confirmation, password reset, invitations, billing): performance of contract.</li>
      </ul>
      <p>We do not sell personal data, and we do not use customer feedback to advertise to anyone.</p>

      <h2>5. Who we share data with</h2>
      <p>We use trusted service providers to run {name}. They may only use the data to provide their service to us:</p>
      <ul>
        <li><strong>Supabase</strong>: database, file storage and sign-in.</li>
        <li><strong>Vercel</strong>: website hosting.</li>
        <li><strong>OpenAI</strong>: AI analysis of feedback and voice-note transcription.</li>
        <li><strong>Paystack</strong>: payments.</li>
        <li><strong>Email providers</strong>: sending account and service emails.</li>
      </ul>
      <p>
        Feedback is visible to the business it was left for and to the team members that business invites. We may also disclose data
        where the law requires it.
      </p>

      <h2>6. International transfers</h2>
      <p>
        Some of our providers store or process data outside Nigeria, for example in the European Union or the United States. Where
        this happens, we rely on the safeguards allowed under the NDPA, such as the provider&apos;s contractual commitments to protect
        the data.
      </p>

      <h2>7. How long we keep data</h2>
      <ul>
        <li>Account and business data: for as long as the account is open, then deleted within a reasonable period after it is closed.</li>
        <li>Customer feedback: until the business deletes it or closes its account.</li>
        <li>Billing records: as long as tax and accounting law requires.</li>
        <li>Spam-prevention hashes and server logs: only as long as needed for security.</li>
      </ul>

      <h2>8. Your rights</h2>
      <p>Under the NDPA you have the right to:</p>
      <ul>
        <li>be told how your data is used (this policy);</li>
        <li>get a copy of your personal data;</li>
        <li>have inaccurate data corrected;</li>
        <li>have your data deleted;</li>
        <li>object to or restrict certain processing;</li>
        <li>receive your data in a portable format;</li>
        <li>withdraw consent at any time, without affecting what happened before you withdrew it.</li>
      </ul>
      <p>
        To use any of these rights, contact us at <ContactLine />. We will respond within the time the law allows. You can also
        complain to the Nigeria Data Protection Commission (NDPC).
      </p>

      <h2>9. Security</h2>
      <p>
        We protect data with encrypted connections (HTTPS), access controls so each business sees only its own data, and limited
        staff access. No system is perfectly secure. If a breach affects your data in a way that puts you at risk, we will tell you
        and the NDPC as the law requires.
      </p>

      <h2>10. Children</h2>
      <p>
        Business accounts are for adults (18 or over). The feedback pages are not aimed at children, and we do not knowingly collect
        children&apos;s data.
      </p>

      <h2>11. Changes to this policy</h2>
      <p>
        We may update this policy. We will change the date at the top and, for important changes, tell business users by email or in
        the app.
      </p>

      <h2>12. Contact</h2>
      <p>
        Questions about privacy? Contact us at <ContactLine />. See also our <Link href="/terms">Terms of Service</Link>.
      </p>
    </LegalPage>
  );
}
