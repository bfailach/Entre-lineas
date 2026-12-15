import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { getSession } from "@/lib/auth/session";

export type AdminUser = { id: string; name: string; email: string };

/**
 * The signed-in admin, or null. Reads the role from the database on every
 * call, so a revoked admin loses access at once, whatever the session says.
 */
export async function currentAdmin(): Promise<AdminUser | "anonymous" | null> {
  const session = await getSession();
  if (!session) return "anonymous";
  const [u] = await db.execute<AdminUser>(sql`SELECT id, name, email FROM users WHERE id = ${session.user.id} AND role = 'admin'`);
  return u ?? null;
}

export async function isAdmin(userId: string): Promise<boolean> {
  const [u] = await db.execute<{ ok: boolean }>(sql`SELECT true AS ok FROM users WHERE id = ${userId} AND role = 'admin'`);
  return Boolean(u);
}
