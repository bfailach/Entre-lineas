import "server-only";
import type { ProviderId } from "./types";

/** Which provider checkout uses. Defaults to the local test provider. */
export function activeProvider(): ProviderId {
  const p = (process.env.PAYMENTS_PROVIDER ?? "test").toLowerCase();
  if (p === "wompi" || p === "mercadopago") return p;
  return "test";
}

/** The test provider is off in production unless explicitly allowed (staging). */
export function testPaymentsAllowed(): boolean {
  return process.env.NODE_ENV !== "production" || process.env.ALLOW_TEST_PAYMENTS === "true";
}

export function appUrl(): string {
  return (process.env.APP_URL ?? process.env.BETTER_AUTH_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

export function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not set`);
  return v;
}
