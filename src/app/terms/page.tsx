import type { Metadata } from "next";
import Link from "next/link";
import { siteConfig } from "@/config/site";
import { ContactLine, LegalPage } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: `The terms for using ${siteConfig.name}.`,
};

export default function TermsPage() {
  const name = siteConfig.name;
  return (
    <LegalPage title="Terms of Service" updated="18 December 2026">
      <p>
        These terms are an agreement between you and {name} (&ldquo;we&rdquo;, &ldquo;us&rdquo;) for using the {name} website and
        app (the &ldquo;service&rdquo;). By creating an account or using the service you agree to these terms. If you use {name} for
        a business, you confirm you are allowed to agree on its behalf.
      </p>

      <h2>1. The service</h2>
      <p>
        {name} helps businesses collect feedback from their customers through links, QR codes and messages, analyses that feedback
        (including with AI), and suggests ways to improve. Features depend on your plan and may change over time.
      </p>

      <h2>2. Your account</h2>
      <ul>
        <li>You must be at least 18 and give accurate information.</li>
        <li>Keep your password safe. You are responsible for what happens under your account and your team&apos;s accounts.</li>
        <li>Tell us straight away if you think someone has accessed your account without permission.</li>
      </ul>

      <h2>3. Your responsibilities as a business</h2>
      <p>When you collect feedback with {name}, you are responsible for how you use it. You agree to:</p>
      <ul>
        <li>collect and use customer data lawfully, including under the Nigeria Data Protection Act 2023;</li>
        <li>contact customers only when they have asked you to, and use their details only for that purpose;</li>
        <li>not write fake feedback, pay or pressure people for reviews, or edit customer feedback to change its meaning;</li>
        <li>
          follow the rules of any review platform you send customers to, such as Google&apos;s review policies, which forbid offering
          rewards for reviews;
        </li>
        <li>share a customer&apos;s feedback publicly only if they agreed to it.</li>
      </ul>

      <h2>4. Acceptable use</h2>
      <p>You must not use the service to:</p>
      <ul>
        <li>break any law or anyone&apos;s rights;</li>
        <li>send spam or messages people did not ask for;</li>
        <li>upload harmful, hateful, misleading or illegal content;</li>
        <li>try to access other businesses&apos; data, test or break our security, or overload the service;</li>
        <li>copy, resell or rebuild the service without our written permission.</li>
      </ul>
      <p>We may remove content or suspend accounts that break these rules.</p>

      <h2>5. Feedback and content</h2>
      <p>
        You own the content you add, and the feedback your customers give belongs to you and them. You give us permission to store,
        process and display it only as needed to run the service for you. See our <Link href="/privacy">Privacy Policy</Link> for how
        we handle personal data.
      </p>

      <h2>6. AI features</h2>
      <p>
        Summaries, sentiment, suggested replies, tips and other AI results are generated automatically and can be wrong or incomplete.
        Check them before you rely on them or send them to anyone. You are responsible for what you publish or send.
      </p>

      <h2>7. Plans, payment and cancellation</h2>
      <ul>
        <li>The Free plan has usage limits. Paid plans are billed in Nigerian Naira (₦) at the price shown when you subscribe.</li>
        <li>Payments are processed by Paystack. Paid plans renew automatically each month or year until you cancel.</li>
        <li>
          You can cancel at any time from Billing. Your plan stays active until the end of the period you paid for, and then will not
          renew.
        </li>
        <li>
          Except where the law requires otherwise, payments are not refunded, including for partly used periods. If you think you were
          charged in error, contact us.
        </li>
        <li>We may change prices. We will tell you in advance, and a new price applies from your next billing period.</li>
        <li>
          If a renewal payment fails, paid features stay on until the end of the period you already paid for. After that, your account
          moves to the Free plan until payment is made.
        </li>
      </ul>

      <h2>8. Availability and changes</h2>
      <p>
        We work to keep {name} running smoothly, but we do not promise it will always be available or free of errors. We may improve,
        change or remove features. If we make a change that significantly reduces a paid feature, we will tell you in advance.
      </p>

      <h2>9. Ending your account</h2>
      <p>
        You can stop using the service at any time and ask us to close your account. We may suspend or close an account that breaks
        these terms or puts other users or the service at risk. Where it is reasonable, we will warn you first.
      </p>

      <h2>10. Our intellectual property</h2>
      <p>
        The service, its design, software and the {name} name and logo belong to us. These terms do not give you any rights to them
        beyond using the service.
      </p>

      <h2>11. Disclaimers</h2>
      <p>
        The service is provided &ldquo;as is&rdquo;. As far as the law allows, we do not give guarantees about results, such as more
        reviews, higher ratings or more sales.
      </p>

      <h2>12. Limitation of liability</h2>
      <p>
        As far as the law allows, we are not liable for indirect or consequential losses, such as lost profits, revenue or data. Our
        total liability to you for any claim is limited to the amount you paid us in the 12 months before the claim. Nothing in these
        terms limits liability that cannot be limited by law.
      </p>

      <h2>13. Indemnity</h2>
      <p>
        You agree to cover our reasonable losses and costs if a claim is brought against us because of your content, how you used
        customer data, or your breach of these terms.
      </p>

      <h2>14. Governing law</h2>
      <p>
        These terms are governed by the laws of the Federal Republic of Nigeria. Any dispute will be handled by the courts of Lagos
        State, Nigeria, unless we agree to resolve it another way.
      </p>

      <h2>15. Changes to these terms</h2>
      <p>
        We may update these terms. We will change the date at the top and, for important changes, tell you by email or in the app.
        If you keep using the service after a change takes effect, you accept the new terms.
      </p>

      <h2>16. Contact</h2>
      <p>
        Questions about these terms? Contact us at <ContactLine />.
      </p>
    </LegalPage>
  );
}
