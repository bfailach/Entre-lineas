export type ProviderId = "test" | "wompi" | "mercadopago";

export type CheckoutRequest = {
  paymentId: string;
  orderNumber: string;
  amountMinor: number;
  currency: string;
  buyerEmail: string;
  locale: string;
  /** Absolute URL the buyer returns to. Display only: never trusted for status. */
  returnUrl: string;
  /** Absolute URL providers post notifications to. */
  notifyUrl: string;
  title: string;
};

export type CheckoutSession = { redirectUrl: string; providerRef?: string };

/** What a verified provider notification says happened. */
export type PaymentOutcome = {
  provider: ProviderId;
  /** Our payments.id, echoed back by the provider as the reference. */
  paymentId: string;
  providerRef: string;
  status: "approved" | "declined" | "pending";
  providerStatus: string;
  amountMinor: number;
  currency: string;
  method?: string;
  /** Unique per notification, for de-duplication. */
  eventId: string;
};
