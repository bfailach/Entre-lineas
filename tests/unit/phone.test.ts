import { afterEach, describe, expect, it, vi } from "vitest";
import { maskPhone, normalizeMobile } from "@/lib/phone";
import { codeText, sendCode, smsAvailable } from "@/lib/sms";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Colombian mobile numbers", () => {
  it.each(["3001234567", "300 123 4567", "+57 300 123 4567", "57 (300) 123-4567", "0057 300.123.4567"])("reads %s", (s) => {
    expect(normalizeMobile(s)).toBe("+573001234567");
  });
  it.each(["", "601 123 4567", "300 123 456", "300 123 45678", "+1 300 123 4567", "+5730012345a7", "3001234567;x"])("refuses %j", (s) => {
    expect(normalizeMobile(s)).toBeNull();
  });
  it("masks all but the last four digits", () => {
    expect(maskPhone("+573001234567")).toBe("••• 4567");
  });
});

describe("text messages", () => {
  const twilio = (from: string) => {
    vi.stubEnv("TWILIO_ACCOUNT_SID", "AC1");
    vi.stubEnv("TWILIO_AUTH_TOKEN", "secret");
    vi.stubEnv("TWILIO_FROM", from);
  };

  it.each(["en", "es"])("fits one plain message (%s)", (locale) => {
    const text = codeText(locale, "012345");
    expect(text).toContain("012345");
    expect(text).toMatch(/^[\x20-\x7e]{1,160}$/);
  });

  it("is off in production without keys", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ALLOW_TEST_SMS", "");
    vi.stubEnv("TWILIO_ACCOUNT_SID", "");
    expect(smsAvailable()).toBe(false);
    twilio("+15005550006");
    expect(smsAvailable()).toBe(true);
  });

  it("never logs the code in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("TWILIO_ACCOUNT_SID", "");
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    await sendCode("+573001234567", "en", "987654");
    expect(JSON.stringify(log.mock.calls)).not.toContain("987654");
  });

  it.each([["+15005550006", "From"], ["MG123", "MessagingServiceSid"]])("sends through Twilio from %s", async (from, param) => {
    twilio(from);
    const fetch = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => new Response("{}", { status: 201 }));
    vi.stubGlobal("fetch", fetch);
    await sendCode("+573001234567", "es", "123456");
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe("https://api.twilio.com/2010-04-01/Accounts/AC1/Messages.json");
    const body = init.body as URLSearchParams;
    expect(body.get("To")).toBe("+573001234567");
    expect(body.get(param)).toBe(from);
  });

  it("reports a refused message", async () => {
    twilio("+15005550006");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 400 })));
    await expect(sendCode("+573001234567", "es", "123456")).rejects.toThrow(/400/);
  });
});
