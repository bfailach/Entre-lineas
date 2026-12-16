import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { ButtonLink } from "@/components/ui/Button";
import { Stamp } from "@/components/ui/Stamp";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("NotFound");
  return { title: t("title") };
}

export default function NotFound() {
  const t = useTranslations("NotFound");
  return (
    <main className="mx-auto flex max-w-[720px] flex-col items-center px-4 py-24 text-center">
      <Stamp tone="red" rotate={-8} size={120} shape="postage" mark="?" ring="ENTRE LÍNEAS">404</Stamp>
      <h1 className="mt-8 text-[2rem] font-medium">{t("title")}</h1>
      <p className="mt-3 text-sm text-ink">{t("lead")}</p>
      <ButtonLink href="/books" className="mt-6">{t("back")}</ButtonLink>
    </main>
  );
}
