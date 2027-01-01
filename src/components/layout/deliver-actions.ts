"use server";
import { refresh } from "next/cache";
import { getSession } from "@/lib/auth/session";
import { rememberPlace, savedPlaces } from "@/lib/commerce/deliver-to";
import { parsePlace } from "@/lib/commerce/place";

/** The header's "Deliver to": one of the reader's own addresses, or a listed city. */
export async function chooseDeliverTo(form: FormData) {
  const place = parsePlace(String(form.get("place") ?? ""));
  if (!place) return;
  if ("addressId" in place) {
    const session = await getSession();
    const own = session && (await savedPlaces(session.user.id)).some((a) => a.id === place.addressId);
    if (!own) return;
  }
  await rememberPlace("addressId" in place ? place.addressId : place.city);
  refresh();
}
