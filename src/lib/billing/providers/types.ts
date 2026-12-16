/**
 * Payment provider abstraction. Paystack is implemented; Flutterwave (or any
 * other provider) can be added by implementing this interface and adding it
 * to getProvider() in ../service.ts.
 */
export interface InitializeInput {
  reference: string;
  email: string;
  amountKobo: number;
  currency: string;
  callbackUrl: string;
  providerPlanCode: string | null;
  metadata: Record<string, string>;
}

export interface VerifiedPayment {
  reference: string;
  status: "success" | "failed" | "abandoned" | "pending";
  amountKobo: number;
  currency: string;
  paidAt: string | null;
  customerCode: string | null;
  raw: unknown;
}

export interface PaymentProvider {
  id: "paystack" | "flutterwave" | "demo";
  initialize(input: InitializeInput): Promise<{ authorizationUrl: string }>;
  verify(reference: string): Promise<VerifiedPayment>;
  /** Stop a provider-managed recurring subscription (no-op if not recurring). */
  cancelRecurring(subscriptionCode: string, emailToken: string | null): Promise<void>;
}
