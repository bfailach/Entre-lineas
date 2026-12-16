/**
 * Which request headers carry the client's address. Only headers the host
 * itself sets are trusted: a client can send cf-connecting-ip or
 * x-real-ip to a site that is not behind that proxy, and would get a fresh
 * "address" (and a fresh rate limit) on every request.
 *
 * Vercel overwrites x-forwarded-for and sets x-vercel-forwarded-for.
 * Cloudflare's header is used only when TRUST_CLOUDFLARE=true.
 */
export function trustedIpHeaders(): string[] {
  if (process.env.TRUST_CLOUDFLARE === "true") return ["cf-connecting-ip", "x-forwarded-for"];
  if (process.env.VERCEL) return ["x-vercel-forwarded-for", "x-forwarded-for"];
  return ["x-forwarded-for"];
}

/** The client's address from trusted headers, or null. */
export function clientIp(h: Headers): string | null {
  for (const name of trustedIpHeaders()) {
    const v = h.get(name)?.split(",")[0]?.trim();
    if (v) return v;
  }
  return null;
}
