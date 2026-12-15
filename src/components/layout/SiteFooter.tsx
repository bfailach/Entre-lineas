import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { LogoMark } from "./Logo";

export async function SiteFooter() {
  const t = await getTranslations("Footer");
  const h = await getTranslations("Header");
  return (
    <footer className="on-dark mt-20 bg-deep px-4 pb-28 pt-10 text-paper md:px-8 md:pb-10">
      <div className="mx-auto grid max-w-[1320px] gap-8 md:grid-cols-[2fr_1fr_1fr]">
        <div>
          <p className="flex items-center gap-2.5 text-lg font-semibold tracking-[0.06em]">
            <LogoMark size={28} /> ENTRE LÍNEAS
          </p>
          <p className="mt-3 max-w-md text-sm leading-relaxed">{t("tagline")}</p>
        </div>
        <div>
          <h2 className="text-xs uppercase tracking-[0.14em] text-sky">{t("shop")}</h2>
          <ul className="mt-3 space-y-2 text-sm">
            <li><Link className="text-paper hover:text-sky" href="/books">{h("allBooks")}</Link></li>
            <li><Link className="text-paper hover:text-sky" href={{ pathname: "/books", query: { type: "used" } }}>{h("used")}</Link></li>
            <li><Link className="text-paper hover:text-sky" href={{ pathname: "/books", query: { notes: "1" } }}>{h("withNotes")}</Link></li>
          </ul>
        </div>
        <div>
          <h2 className="text-xs uppercase tracking-[0.14em] text-sky">{t("help")}</h2>
          <ul className="mt-3 space-y-2 text-sm">
            <li><Link className="text-paper hover:text-sky" href="/help">{t("helpCenter")}</Link></li>
            <li><Link className="text-paper hover:text-sky" href={{ pathname: "/help", hash: "protection" }}>{t("buyerProtection")}</Link></li>
            <li><Link className="text-paper hover:text-sky" href={{ pathname: "/help", hash: "shipping" }}>{t("shipping")}</Link></li>
            <li><Link className="text-paper hover:text-sky" href={{ pathname: "/help", hash: "returns" }}>{t("returns")}</Link></li>
            <li><Link className="text-paper hover:text-sky" href={{ pathname: "/help", hash: "privacy" }}>{t("privacy")}</Link></li>
            <li>{t("accessibility")}</li>
          </ul>
        </div>
      </div>
      <p className="mx-auto mt-8 max-w-[1320px] border-t border-dashed border-paper/50 pt-4 text-[0.6875rem] uppercase tracking-[0.1em]">
        {t("rights")}
      </p>
    </footer>
  );
}
