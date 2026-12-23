import "server-only";
import { passkey } from "@better-auth/passkey";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { after } from "next/server";
import { haveIBeenPwned } from "better-auth/plugins/haveibeenpwned";
import { twoFactor } from "better-auth/plugins/two-factor";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { authCookieOptions } from "@/lib/auth/cookies";
import { recoveryPhone } from "@/lib/auth/recovery-phone-plugin";
import { trustedIpHeaders } from "@/lib/client-ip";
import { deliverQueuedEmails, enqueueEmail, sendEmailNow } from "@/lib/email/outbox";

const baseURL = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
const google =
  process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
    ? { clientId: process.env.GOOGLE_CLIENT_ID, clientSecret: process.env.GOOGLE_CLIENT_SECRET }
    : undefined;

export const auth = betterAuth({
  appName: "Entre líneas",
  baseURL,
  secret: process.env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: schema.users,
      session: schema.sessions,
      account: schema.accounts,
      verification: schema.verifications,
      passkey: schema.passkeys,
      twoFactor: schema.twoFactors,
      rateLimit: schema.rateLimits,
    },
  }),
  user: {
    additionalFields: {
      role: { type: "string", input: false, defaultValue: "customer" },
      locale: { type: "string", required: false, defaultValue: "en" },
      currency: { type: "string", required: false, defaultValue: "COP", input: false },
    },
  },
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 12,
    maxPasswordLength: 128,
    // Email verification is switched on once the email provider (Resend) is connected.
    requireEmailVerification: false,
    resetPasswordTokenExpiresIn: 60 * 60,
    revokeSessionsOnPasswordReset: true,
    // Not awaited, so the answer takes as long whether or not the address has
    // an account (no account means no email is sent). after() keeps the send
    // alive past the response on serverless hosts.
    sendResetPassword: async ({ user, url }) => {
      const locale = (user as { locale?: string }).locale === "es" ? "es" : "en";
      after(() => sendEmailNow(user.email, "password_reset", locale, { name: user.name, url }).catch((e) => console.error("[password reset email]", e)));
    },
    // Tell the owner, whichever way the reset came in: a stolen phone line or mailbox shows up here.
    onPasswordReset: async ({ user }) => {
      const locale = (user as { locale?: string }).locale === "es" ? "es" : "en";
      after(async () => {
        try {
          await enqueueEmail(db, user.email, "security_notice", locale, { name: user.name, kind: "password_changed" });
          await deliverQueuedEmails();
        } catch (e) {
          console.error("[password changed email]", e);
        }
      });
    },
  },
  socialProviders: google ? { google } : {},
  session: {
    expiresIn: 60 * 60 * 24 * 30,
    updateAge: 60 * 60 * 24,
    freshAge: 60 * 10,
  },
  rateLimit: {
    enabled: true,
    storage: "database",
    window: 60,
    max: 100,
    customRules: {
      // Every page asks for the session. Many readers in Colombia share one
      // public address (mobile carriers use CGNAT), so counting these against
      // the 100-a-minute limit locked whole networks out after a few clicks.
      "/get-session": false,
      "/sign-in/email": { window: 60, max: 5 },
      "/sign-up/email": { window: 60, max: 3 },
      "/request-password-reset": { window: 15 * 60, max: 3 },
      "/reset-password": { window: 60, max: 5 },
      "/recovery-phone/add": { window: 15 * 60, max: 5 },
      "/recovery-phone/confirm": { window: 60, max: 5 },
      "/recovery-phone/forgot": { window: 15 * 60, max: 3 },
      "/recovery-phone/verify": { window: 60, max: 5 },
      "/two-factor/verify-totp": { window: 60, max: 5 },
      "/two-factor/verify-backup-code": { window: 60, max: 5 },
    },
  },
  advanced: {
    ...authCookieOptions,
    // Rate limits key on the client's address. Only trust a header the host
    // itself sets: a client can send cf-connecting-ip to any site that is not
    // behind Cloudflare and dodge the sign-in limits with a new "address" each try.
    ipAddress: { ipAddressHeaders: trustedIpHeaders() },
  },
  plugins: [
    passkey({
      rpID: process.env.PASSKEY_RP_ID ?? "localhost",
      rpName: "Entre líneas",
      origin: baseURL,
    }),
    twoFactor({
      issuer: "Entre líneas",
      allowPasswordless: true,
      backupCodeOptions: { amount: 10, length: 10 },
    }),
    recoveryPhone(),
    ...(process.env.CHECK_PWNED_PASSWORDS === "true" ? [haveIBeenPwned()] : []),
    nextCookies(), // must stay last
  ],
});

export type Session = typeof auth.$Infer.Session;
