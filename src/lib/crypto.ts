import "server-only";
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from "node:crypto";

/**
 * Field-level encryption for addresses, phone numbers and tax IDs
 * (AES-256-GCM). Key from FIELD_ENCRYPTION_KEY (32 bytes, base64).
 * Format: v1.<iv>.<tag>.<ciphertext>, all base64url.
 */
function key(): Buffer {
  const raw = process.env.FIELD_ENCRYPTION_KEY;
  if (!raw) throw new Error("FIELD_ENCRYPTION_KEY is not set");
  const k = Buffer.from(raw, "base64");
  if (k.length !== 32) throw new Error("FIELD_ENCRYPTION_KEY must be 32 bytes (base64)");
  return k;
}

export function encryptField(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const ct = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), ct.toString("base64url")].join(".");
}

export function decryptField(token: string): string {
  const [v, iv, tag, ct] = token.split(".");
  if (v !== "v1" || !iv || !tag || !ct) throw new Error("Unknown ciphertext format");
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(ct, "base64url")), decipher.final()]).toString("utf8");
}

/**
 * Keyed hash for looking up a value that is stored encrypted. Unlike a plain
 * hash, short inputs (phone numbers, 6-digit codes) can't be guessed without the key.
 */
export function blindIndex(purpose: string, value: string): string {
  return createHmac("sha256", key()).update(`${purpose}\0${value}`).digest("base64url");
}

export function sha256(s: string): string {
  return createHash("sha256").update(s).digest("hex");
}
