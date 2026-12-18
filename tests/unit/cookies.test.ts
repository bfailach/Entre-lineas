import { getCookies } from "better-auth/cookies";
import { afterEach, describe, expect, it, vi } from "vitest";

// The policy reads NODE_ENV when it loads, so each case loads it fresh.
async function load(env: "production" | "development") {
  vi.stubEnv("NODE_ENV", env);
  vi.resetModules();
  const policy = await import("@/lib/cookie-policy");
  const { authCookieOptions } = await import("@/lib/auth/cookies");
  const { routing } = await import("@/i18n/routing");
  return { ...policy, authCookieOptions, routing };
}

afterEach(() => vi.unstubAllEnvs());

const target = { httpOnly: true, sameSite: "lax", secure: true, path: "/" };

describe("cookies in production", () => {
  it("issues the session as __Secure-, HttpOnly, SameSite=Lax, Path=/", async () => {
    const { authCookieOptions } = await load("production");
    const c = getCookies({ baseURL: "https://example.com", advanced: { ...authCookieOptions } });
    for (const cookie of [c.sessionToken, c.sessionData, c.dontRememberToken, c.accountData]) {
      expect(cookie.name.startsWith("__Secure-el.")).toBe(true);
      expect(cookie.attributes).toMatchObject(target);
    }
  });

  it("keeps Secure even when BETTER_AUTH_URL is left on http", async () => {
    const { authCookieOptions } = await load("production");
    const c = getCookies({ baseURL: "http://localhost:3000", advanced: { ...authCookieOptions } });
    expect(c.sessionToken.attributes.secure).toBe(true);
  });

  it("gives the guest cart the same flags", async () => {
    const { serverCookie } = await load("production");
    expect(serverCookie).toEqual(target);
  });

  it("marks the language cookie Secure and Lax, but leaves it readable to the switcher", async () => {
    const { routing } = await load("production");
    expect(routing.localeCookie).toMatchObject({ name: "NEXT_LOCALE", sameSite: "lax", secure: true, path: "/" });
  });
});

describe("cookies in development", () => {
  it("drops Secure so http://localhost still signs in", async () => {
    const { authCookieOptions, serverCookie } = await load("development");
    const c = getCookies({ baseURL: "http://localhost:3000", advanced: { ...authCookieOptions } });
    expect(c.sessionToken.name).toBe("el.session_token");
    expect(c.sessionToken.attributes).toMatchObject({ ...target, secure: false });
    expect(serverCookie.secure).toBe(false);
  });
});
