import "server-only";
import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthEndpoint, sensitiveSessionMiddleware } from "better-auth/api";
import { generateRandomString } from "better-auth/crypto";
import { after } from "next/server";
import { z } from "zod";
import { deliverQueuedEmails } from "@/lib/email/outbox";
import { maskPhone, normalizeMobile } from "@/lib/phone";
import { smsAvailable } from "@/lib/sms";
import { confirmAddCode, redeemResetCode, removeRecoveryPhone, requestAddCode, requestResetCode } from "./recovery-phone";

const phone = z.string().max(30);
const code = z.string().regex(/^\d{6}$/);
const locale = z.enum(["en", "es"]).default("en");

const fail = (status: "BAD_REQUEST" | "FORBIDDEN" | "NOT_FOUND" | "TOO_MANY_REQUESTS", c: string) => new APIError(status, { code: c, message: c });

function mobile(input: string): string {
  if (!smsAvailable()) throw fail("NOT_FOUND", "SMS_UNAVAILABLE");
  const n = normalizeMobile(input);
  if (!n) throw fail("BAD_REQUEST", "INVALID_PHONE");
  return n;
}

/**
 * Password reset by text message, as Better Auth endpoints so they get its
 * origin check and database rate limits. A right code is traded for the same
 * single-use token the emailed link carries, and /reset-password does the rest.
 */
export const recoveryPhone = () =>
  ({
    id: "recovery-phone",
    endpoints: {
      addRecoveryPhone: createAuthEndpoint(
        "/recovery-phone/add",
        { method: "POST", body: z.object({ phone, password: z.string().max(128).optional(), locale }), use: [sensitiveSessionMiddleware] },
        async (ctx) => {
          const { session, user } = ctx.context.session;
          const to = mobile(ctx.body.phone);
          // This number will be able to reset the password, so an unlocked
          // screen or a stolen session is not enough to add one.
          const stored = (await ctx.context.internalAdapter.findCredentialAccount(user.id))?.password;
          if (stored) {
            const ok = await ctx.context.password.verify({ hash: stored, password: ctx.body.password ?? "" });
            if (!ok) throw fail("BAD_REQUEST", "INVALID_PASSWORD");
          } else if (Date.now() - new Date(session.createdAt).getTime() > ctx.context.sessionConfig.freshAge * 1000) {
            throw fail("FORBIDDEN", "SESSION_NOT_FRESH");
          }
          if (!(await requestAddCode(user.id, to, ctx.body.locale))) throw fail("TOO_MANY_REQUESTS", "TOO_MANY_CODES");
          return ctx.json({ status: true });
        },
      ),
      confirmRecoveryPhone: createAuthEndpoint(
        "/recovery-phone/confirm",
        { method: "POST", body: z.object({ code }), use: [sensitiveSessionMiddleware] },
        async (ctx) => {
          const saved = await confirmAddCode(ctx.context.session.user.id, ctx.body.code);
          if (!saved) throw fail("BAD_REQUEST", "INVALID_CODE");
          after(() => deliverQueuedEmails().catch((e) => console.error("[email] delivery failed", e)));
          return ctx.json({ phone: maskPhone(saved) });
        },
      ),
      removeRecoveryPhone: createAuthEndpoint("/recovery-phone/remove", { method: "POST", use: [sensitiveSessionMiddleware] }, async (ctx) => {
        await removeRecoveryPhone(ctx.context.session.user.id);
        return ctx.json({ status: true });
      }),
      forgotPasswordPhone: createAuthEndpoint("/recovery-phone/forgot", { method: "POST", body: z.object({ phone, locale }) }, async (ctx) => {
        const to = mobile(ctx.body.phone);
        // All the work happens after the answer, which is therefore the same,
        // and as fast, whether or not the number has an account.
        after(() => requestResetCode(to, ctx.body.locale).catch((e) => console.error("[password reset sms]", e)));
        return ctx.json({ status: true });
      }),
      verifyForgotPasswordPhone: createAuthEndpoint("/recovery-phone/verify", { method: "POST", body: z.object({ phone, code }) }, async (ctx) => {
        const userId = await redeemResetCode(mobile(ctx.body.phone), ctx.body.code);
        if (!userId) throw fail("BAD_REQUEST", "INVALID_CODE");
        const token = generateRandomString(24, "a-z", "A-Z", "0-9");
        await ctx.context.internalAdapter.createVerificationValue({
          identifier: `reset-password:${token}`,
          value: userId,
          expiresAt: new Date(Date.now() + 10 * 60 * 1000),
        });
        return ctx.json({ token });
      }),
    },
  }) satisfies BetterAuthPlugin;
