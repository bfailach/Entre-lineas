import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { emailOutbox } from "@/db/schema";
import { renderEmail, type EmailPayloads, type EmailTemplate } from "./templates";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Queue an email inside the caller's transaction; it is delivered after commit. */
export async function enqueueEmail<T extends EmailTemplate>(tx: Tx | typeof db, to: string, template: T, locale: string, payload: EmailPayloads[T]) {
  await tx.insert(emailOutbox).values({ toEmail: to, template, locale, payload });
}

async function send(to: string, mail: { subject: string; html: string; text: string }): Promise<string> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!key || !from) {
    // No provider configured (development, CI): log instead of sending.
    console.info(`[email:dev] to=${to} subject=${JSON.stringify(mail.subject)}`);
    // Locally, print the body too so links (password reset) can be followed.
    if (process.env.NODE_ENV !== "production") console.info(mail.text);
    return "dev";
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    signal: AbortSignal.timeout(10_000),
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [to], subject: mail.subject, html: mail.html, text: mail.text }),
  });
  if (!res.ok) throw new Error(`Email provider responded ${res.status}`);
  const body = (await res.json()) as { id?: string };
  return body.id ?? "sent";
}

/** Renders and sends one email now, without the outbox. For messages that must not be stored. */
export async function sendEmailNow<T extends EmailTemplate>(to: string, template: T, locale: string, payload: EmailPayloads[T]): Promise<void> {
  await send(to, renderEmail(template, locale, payload));
}

/** Sends queued emails. Safe to run concurrently: rows are claimed with SKIP LOCKED. */
export async function deliverQueuedEmails(limit = 20): Promise<number> {
  let sent = 0;
  await db.transaction(async (tx) => {
    const rows = await tx.execute<{ id: string; to_email: string; template: EmailTemplate; locale: string; payload: unknown; attempts: number }>(sql`
      SELECT id, to_email, template, locale, payload, attempts FROM email_outbox
      WHERE status = 'queued' ORDER BY created_at LIMIT ${limit} FOR UPDATE SKIP LOCKED`);
    for (const r of rows) {
      try {
        const mail = renderEmail(r.template, r.locale, r.payload as EmailPayloads[EmailTemplate]);
        const ref = await send(r.to_email, mail);
        await tx.execute(sql`UPDATE email_outbox SET status = 'sent', sent_at = now(), attempts = attempts + 1, provider_ref = ${ref} WHERE id = ${r.id}`);
        sent++;
      } catch (err) {
        const failed = r.attempts + 1 >= 5;
        await tx.execute(sql`UPDATE email_outbox SET attempts = attempts + 1, last_error = ${String(err).slice(0, 500)},
          status = ${failed ? "failed" : "queued"}::email_status WHERE id = ${r.id}`);
      }
    }
  });
  return sent;
}
