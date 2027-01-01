import { useTranslations } from "next-intl";
import { ButtonLink } from "@/components/ui/Button";
import { Art } from "./Art";

/** An invitation to sell, at the end of the home page. */
export function SellBanner() {
  const t = useTranslations("Home");
  const th = useTranslations("Header");
  return (
    <section aria-labelledby="sell" className="mt-16 grid bg-butter text-deep md:grid-cols-[1fr_22.5rem]">
      <div className="self-center p-6 md:p-10">
        <h2 id="sell" className="text-[1.75rem] font-medium leading-tight text-balance md:text-[2.25rem]">{t("sellTitle")}</h2>
        <p className="mt-2.5 text-[0.9375rem] leading-relaxed">{t("sellLead")}</p>
        <ButtonLink href="/sell" variant="deep" className="mt-5">{th("sell")}</ButtonLink>
      </div>
      <div className="relative min-h-56">
        <Art name="peach" position="55% 22%" sizes="(min-width: 768px) 360px, 100vw" />
      </div>
    </section>
  );
}
