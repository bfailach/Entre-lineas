import "server-only";
import { createTranslator } from "next-intl";
import en from "../../../messages/en.json";
import es from "../../../messages/es.json";

function twilio() {
  const { TWILIO_ACCOUNT_SID: sid, TWILIO_AUTH_TOKEN: token, TWILIO_FROM: from } = process.env;
  return sid && token && from ? { sid, token, from } : null;
}

/**
 * Whether the store can text. Without Twilio's keys the phone options are
 * hidden in production, unless ALLOW_TEST_SMS=true (CI), where nothing is sent.
 */
export function smsAvailable(): boolean {
  return Boolean(twilio()) || process.env.NODE_ENV !== "production" || process.env.ALLOW_TEST_SMS === "true";
}

/** Plain ASCII and under 160 characters, so it always goes out as one message. */
export function codeText(locale: string, code: string): string {
  const loc = locale === "es" ? "es" : "en";
  return createTranslator({ locale: loc, messages: loc === "es" ? es : en, namespace: "Sms" })("code", { code });
}

export async function sendCode(to: string, locale: string, code: string): Promise<void> {
  const cfg = twilio();
  if (!cfg) {
    // Development: print the code so the flow can be followed. Never in production logs.
    console.info(`[sms:dev] to=…${to.slice(-4)}${process.env.NODE_ENV !== "production" ? ` ${codeText(locale, code)}` : ""}`);
    return;
  }
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${cfg.sid}/Messages.json`, {
    method: "POST",
    headers: { Authorization: `Basic ${Buffer.from(`${cfg.sid}:${cfg.token}`).toString("base64")}` },
    // A Messaging Service (MG…) or a phone number.
    body: new URLSearchParams({ To: to, Body: codeText(locale, code), [cfg.from.startsWith("MG") ? "MessagingServiceSid" : "From"]: cfg.from }),
  });
  if (!res.ok) throw new Error(`SMS provider responded ${res.status}`);
}
