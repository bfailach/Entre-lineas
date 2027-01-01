import { getTranslations } from "next-intl/server";
import { getDeliverTo } from "@/lib/commerce/deliver-to";
import { DeliverToBar, DeliverToMenu } from "./DeliverToPanel";
import { Icon } from "./icons";

const views = { menu: DeliverToMenu, bar: DeliverToBar };

/** Where the reader's books go, and a way to change it. Reads cookies, so render it inside <Suspense>. */
export async function DeliverTo({ view }: { view: keyof typeof views }) {
  const { city, postalCode, addressId, signedIn, saved } = await getDeliverTo();
  const View = views[view];
  return <View city={city} postalCode={postalCode} addressId={addressId} signedIn={signedIn} saved={saved} />;
}

/** Same size as the control, without a place, so nothing moves or changes its mind when it arrives. */
export async function DeliverToFallback({ view }: { view: keyof typeof views }) {
  const t = await getTranslations("DeliverTo");
  return view === "menu" ? (
    <p className="hidden min-h-11 min-w-36 items-center gap-2 px-2.5 text-xs leading-snug lg:flex">
      <Icon name="pin" size={22} />
      <span className="self-start pt-1.5 text-ink">{t("title")}</span>
    </p>
  ) : (
    <p className="flex min-h-11 items-center gap-2 bg-sky px-4 text-sm md:px-8 lg:hidden">
      <Icon name="pin" />
      {t("title")}
    </p>
  );
}
