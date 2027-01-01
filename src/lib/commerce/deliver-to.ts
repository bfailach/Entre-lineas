import "server-only";
import { desc, eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { cache } from "react";
import { db } from "@/db";
import { addresses } from "@/db/schema";
import { getSession } from "@/lib/auth/session";
import { serverCookie } from "@/lib/cookie-policy";
import { decryptField } from "@/lib/crypto";
import { resolvePlace, type DeliverTo, type SavedPlace } from "./place";

/** "Deliver to": a saved address's id or a city. No street or name goes in it. */
export const PLACE_COOKIE = "el_place";

/** A reader's saved addresses, their default first. */
export const savedPlaces = cache(async (userId: string): Promise<SavedPlace[]> => {
  const rows = await db.query.addresses.findMany({
    where: eq(addresses.userId, userId),
    orderBy: [desc(addresses.isDefault), desc(addresses.createdAt)],
  });
  return rows.map((a) => ({
    id: a.id,
    label: a.label,
    recipientName: a.recipientName,
    street: decryptField(a.streetCiphertext),
    city: a.city,
    postalCode: a.postalCode,
  }));
});

/** Where this reader's books go. Reads cookies, so call it inside <Suspense>. */
export const getDeliverTo = cache(async (): Promise<DeliverTo & { signedIn: boolean; saved: SavedPlace[] }> => {
  const session = await getSession();
  const saved = session ? await savedPlaces(session.user.id) : [];
  return { ...resolvePlace((await cookies()).get(PLACE_COOKIE)?.value, saved), signedIn: Boolean(session), saved };
});

/** Only from a Server Action. The caller checks that an address id belongs to the reader. */
export async function rememberPlace(place: string) {
  (await cookies()).set(PLACE_COOKIE, place, { ...serverCookie, maxAge: 60 * 60 * 24 * 180 });
}
