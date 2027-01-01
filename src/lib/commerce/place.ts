import { departmentOf } from "@/lib/colombia";

/** Where books go until the reader says otherwise. */
export const DEFAULT_CITY = "Bogotá";

export type SavedPlace = { id: string; label: string | null; recipientName: string; street: string; city: string; postalCode: string };

export type DeliverTo = {
  city: string;
  postalCode: string | null;
  /** The saved address in use, when the reader has one. */
  addressId: string | null;
  /** False while it is only the default city, so a cart doesn't quote shipping for it. */
  chosen: boolean;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The place cookie holds either a saved address's id or a listed city; anything else is ignored. */
export function parsePlace(raw: string | undefined | null): { addressId: string } | { city: string } | null {
  if (!raw) return null;
  if (UUID.test(raw)) return { addressId: raw.toLowerCase() };
  return departmentOf(raw) ? { city: raw } : null;
}

/**
 * A reader with saved addresses always ships to one of them (the chosen one, or
 * the first, which is their default); a city only counts when there are none.
 */
export function resolvePlace(raw: string | undefined | null, saved: Pick<SavedPlace, "id" | "city" | "postalCode">[]): DeliverTo {
  const place = parsePlace(raw);
  const address = (place && "addressId" in place && saved.find((a) => a.id === place.addressId)) || saved[0];
  if (address) return { city: address.city, postalCode: address.postalCode, addressId: address.id, chosen: true };
  if (place && "city" in place) return { city: place.city, postalCode: null, addressId: null, chosen: true };
  return { city: DEFAULT_CITY, postalCode: null, addressId: null, chosen: false };
}
