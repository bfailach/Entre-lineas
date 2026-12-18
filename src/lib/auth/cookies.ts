import { secureCookies } from "@/lib/cookie-policy";

/**
 * Better Auth's cookie settings (session token, session cache, 2FA, passkey
 * challenge). The library already defaults to HttpOnly, SameSite=Lax and
 * Path=/; they are pinned here so an upgrade can't loosen them. With Secure on,
 * every name also gets the __Secure- prefix, which browsers only accept over HTTPS.
 */
export const authCookieOptions = {
  useSecureCookies: secureCookies,
  cookiePrefix: "el",
  defaultCookieAttributes: { httpOnly: true, sameSite: "lax", path: "/" },
} as const;
