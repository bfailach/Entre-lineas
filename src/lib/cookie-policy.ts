/**
 * One cookie policy for the whole store, matching
 *   Set-Cookie: <name>=<value>; Path=/; Secure; HttpOnly; SameSite=Lax
 *
 * Secure is on wherever the site runs as a production build (every Vercel
 * deployment, previews included); `next dev` on http://localhost needs it
 * off or the browser drops the cookie.
 */
export const secureCookies = process.env.NODE_ENV === "production";

/** For cookies only the server reads: the session, the guest cart. */
export const serverCookie = {
  httpOnly: true,
  sameSite: "lax",
  secure: secureCookies,
  path: "/",
} as const;
