import "server-only";
import { activeProvider, appUrl, testPaymentsAllowed } from "./config";
import { mercadoPagoCheckout } from "./mercadopago";
import type { CheckoutRequest, CheckoutSession, ProviderId } from "./types";
import { wompiCheckout } from "./wompi";

export { activeProvider, appUrl, testPaymentsAllowed };
export type { PaymentOutcome, ProviderId } from "./types";

/** Starts a hosted checkout. Card numbers are entered on the provider's page, never ours. */
export async function startCheckout(provider: ProviderId, req: CheckoutRequest): Promise<CheckoutSession> {
  switch (provider) {
    case "wompi":
      return wompiCheckout(req);
    case "mercadopago":
      return mercadoPagoCheckout(req);
    case "test":
      if (!testPaymentsAllowed()) throw new Error("Test payments are disabled in production");
      return { redirectUrl: `${appUrl()}/${req.locale}/checkout/pay/${req.paymentId}` };
  }
}
