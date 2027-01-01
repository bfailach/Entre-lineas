import { getTranslations } from "next-intl/server";
import { saveAddress } from "@/app/[locale]/checkout/actions";
import { Button, ButtonLink } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Field";
import { PlacePicker } from "./PlacePicker";

/** Every reason saving an address can be refused; the first ones name the field. */
export const ADDRESS_ERRORS = ["recipientName", "street", "city", "postalCode", "phone", "tooMany"] as const;

/** A new shipping address, at checkout or in the account. */
export async function AddressForm({ from, name, error, cancelHref }: { from: "checkout" | "account"; name: string; error?: string; cancelHref?: string }) {
  const t = await getTranslations("Checkout");
  const err = (field: "recipientName" | "street" | "city" | "postalCode" | "phone") => (error === field ? t(`error.${field}`) : undefined);
  return (
    <form action={saveAddress} className="mt-4 grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="from" value={from} />
      <TextField label={t("recipient")} name="recipientName" autoComplete="name" required minLength={2} maxLength={120} defaultValue={name} error={err("recipientName")} className="sm:col-span-2" />
      <TextField label={t("street")} name="street" autoComplete="street-address" required minLength={5} maxLength={200} hint={t("streetHint")} error={err("street")} className="sm:col-span-2" />
      <PlacePicker cityError={err("city")} />
      <TextField label={t("postalCode")} name="postalCode" autoComplete="postal-code" inputMode="numeric" pattern="\d{6}" required hint={t("postalHint")} error={err("postalCode")} />
      <TextField label={t("phone")} name="phone" type="tel" autoComplete="tel" required error={err("phone")} />
      <TextField label={t("label")} name="label" maxLength={40} hint={t("labelHint")} className="sm:col-span-2" />
      <p className="text-[0.6875rem] leading-normal sm:col-span-2">{t("addressPrivacy")}</p>
      <div className="flex flex-wrap gap-3 sm:col-span-2">
        <Button type="submit">{t("saveAddress")}</Button>
        {cancelHref && <ButtonLink href={cancelHref} variant="ghost">{t("cancel")}</ButtonLink>}
      </div>
    </form>
  );
}
