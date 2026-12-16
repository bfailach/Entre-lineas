"use client";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Stamp } from "@/components/ui/Stamp";

/** Shown when a page fails to render, in place of a blank screen. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations("Error");
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className="mx-auto flex max-w-[720px] flex-col items-center px-4 py-24 text-center">
      <Stamp tone="red" rotate={-8} size={120} shape="postage" mark="!" ring="ENTRE LÍNEAS">500</Stamp>
      <h1 className="mt-8 text-[2rem] font-medium">{t("title")}</h1>
      <p className="mt-3 text-sm text-ink">{t("lead")}</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Button onClick={() => reset()}>{t("retry")}</Button>
        <ButtonLink href="/help" variant="ghost">{t("help")}</ButtonLink>
      </div>
    </main>
  );
}
