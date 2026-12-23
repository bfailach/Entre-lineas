import "server-only";
import { randomInt, timingSafeEqual } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { phoneCodes, recoveryPhones, users } from "@/db/schema";
import { blindIndex, decryptField, encryptField } from "@/lib/crypto";
import { enqueueEmail } from "@/lib/email/outbox";
import { maskPhone } from "@/lib/phone";
import { sendCode } from "@/lib/sms";

/**
 * Recovery phones and the 6-digit codes texted to them.
 *
 * Numbers are stored encrypted, with a keyed hash to look them up by. A code
 * lasts 10 minutes, takes 5 guesses and works once, and a number gets at most
 * 5 codes a day per purpose, so guessing a reset code is at best 25 in a
 * million a day.
 */
type Purpose = "add" | "reset";
const CODE_MINUTES = 10;
const MAX_ATTEMPTS = 5;
const MAX_CODES_PER_DAY = 5;

const phoneHash = (phone: string) => blindIndex("recovery-phone", phone);
const codeHash = (phone: string, purpose: Purpose, code: string) => blindIndex(`phone-code:${purpose}`, `${phone}:${code}`);

/** Stores and texts a new code. False when the daily limit is reached. */
async function issueCode(userId: string, phone: string, purpose: Purpose, locale: string): Promise<boolean> {
  const code = String(randomInt(1_000_000)).padStart(6, "0");
  const hash = phoneHash(phone);
  const stored = await db.transaction(async (tx) => {
    // One at a time per account and per number, so parallel requests can't pass the limit.
    await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for("update");
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${hash}, 0))`);
    const [row] = await tx.execute<{ n: number }>(sql`
      SELECT count(*)::int AS n FROM phone_codes
      WHERE purpose = ${purpose} AND (user_id = ${userId} OR phone_hash = ${hash}) AND created_at > now() - interval '1 day'`);
    if ((row?.n ?? 0) >= MAX_CODES_PER_DAY) return false;
    await tx.insert(phoneCodes).values({
      userId,
      purpose,
      phoneHash: hash,
      phoneCiphertext: encryptField(phone),
      codeHash: codeHash(phone, purpose, code),
      expiresAt: sql`now() + make_interval(mins => ${CODE_MINUTES})`,
    });
    return true;
  });
  if (stored) await sendCode(phone, locale, code);
  return stored;
}

/** Spends a guess on the newest code, and the code itself when the guess is right. */
async function redeemCode(where: { userId: string } | { phone: string }, purpose: Purpose, code: string): Promise<{ userId: string; phone: string } | null> {
  const owner = "userId" in where ? sql`user_id = ${where.userId}` : sql`phone_hash = ${phoneHash(where.phone)}`;
  // The limits sit in the UPDATE itself, so parallel guesses each count.
  const [row] = await db.execute<{ id: string; user_id: string; phone_ciphertext: string; code_hash: string }>(sql`
    UPDATE phone_codes SET attempts = attempts + 1
    WHERE id = (SELECT id FROM phone_codes WHERE purpose = ${purpose} AND ${owner} ORDER BY created_at DESC LIMIT 1)
      AND attempts < ${MAX_ATTEMPTS} AND used_at IS NULL AND expires_at > now()
    RETURNING id, user_id, phone_ciphertext, code_hash`);
  if (!row) return null;
  const phone = decryptField(row.phone_ciphertext);
  if (!timingSafeEqual(Buffer.from(codeHash(phone, purpose, code)), Buffer.from(row.code_hash))) return null;
  const spent = await db.execute(sql`UPDATE phone_codes SET used_at = now() WHERE id = ${row.id} AND used_at IS NULL RETURNING id`);
  return spent.length ? { userId: row.user_id, phone } : null;
}

export const requestAddCode = (userId: string, phone: string, locale: string) => issueCode(userId, phone, "add", locale);

/** Saves the number the code was texted to. Returns it, or null when the code is wrong or expired. */
export async function confirmAddCode(userId: string, code: string): Promise<string | null> {
  const ok = await redeemCode({ userId }, "add", code);
  if (!ok) return null;
  const hash = phoneHash(ok.phone);
  await db.transaction(async (tx) => {
    // Numbers get recycled: whoever holds it now has just proved it, so an older account loses it.
    await tx.delete(recoveryPhones).where(eq(recoveryPhones.phoneHash, hash));
    const values = { phoneHash: hash, phoneCiphertext: encryptField(ok.phone), verifiedAt: new Date() };
    await tx.insert(recoveryPhones).values({ userId, ...values }).onConflictDoUpdate({ target: recoveryPhones.userId, set: values });
    const [u] = await tx.select({ email: users.email, name: users.name, locale: users.locale }).from(users).where(eq(users.id, userId));
    if (u) await enqueueEmail(tx, u.email, "security_notice", u.locale, { name: u.name, kind: "phone_added", phone: maskPhone(ok.phone) });
  });
  return ok.phone;
}

export async function removeRecoveryPhone(userId: string): Promise<void> {
  await db.delete(recoveryPhones).where(eq(recoveryPhones.userId, userId));
}

/** The account's number, masked for display. */
export async function maskedRecoveryPhone(userId: string): Promise<string | null> {
  const row = await db.query.recoveryPhones.findFirst({ where: eq(recoveryPhones.userId, userId) });
  return row ? maskPhone(decryptField(row.phoneCiphertext)) : null;
}

/** Texts a reset code if the number is on an account. Callers must not reveal which. */
export async function requestResetCode(phone: string, locale: string): Promise<void> {
  const row = await db.query.recoveryPhones.findFirst({ where: eq(recoveryPhones.phoneHash, phoneHash(phone)) });
  if (row) await issueCode(row.userId, phone, "reset", locale);
}

/** The account a reset code opens, or null. */
export async function redeemResetCode(phone: string, code: string): Promise<string | null> {
  const ok = await redeemCode({ phone }, "reset", code);
  if (!ok) return null;
  // The number may have been removed or moved since the code went out.
  const still = await db.query.recoveryPhones.findFirst({
    where: and(eq(recoveryPhones.userId, ok.userId), eq(recoveryPhones.phoneHash, phoneHash(phone))),
  });
  return still ? ok.userId : null;
}

/** Codes only matter for the daily limit once they expire. */
export async function purgePhoneCodes(): Promise<void> {
  await db.execute(sql`DELETE FROM phone_codes WHERE created_at < now() - interval '2 days'`);
}
