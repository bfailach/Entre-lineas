"use client";
import { useTranslations } from "next-intl";
import { useEffect, useState, useTransition } from "react";
import { saveReaderSettings } from "@/app/[locale]/account/actions";
import { READER_KEY } from "@/components/layout/ReaderSettingsScript";
import { Button } from "@/components/ui/Button";
import { Checkbox, labelClass } from "@/components/ui/Field";
import type { ReaderSettings } from "@/lib/reader-settings";

function apply(s: ReaderSettings) {
  const d = document.documentElement;
  d.style.setProperty("--text-scale", `${s.textScale}%`);
  if (s.highContrast) d.dataset.contrast = "high";
  else delete d.dataset.contrast;
  if (s.dyslexiaFont) d.dataset.dyslexia = "true";
  else delete d.dataset.dyslexia;
  if (s.reduceMotion) d.dataset.motion = "reduce";
  else delete d.dataset.motion;
}

export function ReaderSettingsForm({ initial }: { initial: ReaderSettings }) {
  const t = useTranslations("Account");
  const [s, setS] = useState(initial);
  const [status, setStatus] = useState<string>("");
  const [pending, start] = useTransition();

  // The account copy wins over this device when the page loads.
  useEffect(() => {
    localStorage.setItem(READER_KEY, JSON.stringify(initial));
    apply(initial);
  }, [initial]);

  const update = (patch: Partial<ReaderSettings>) => {
    const next = { ...s, ...patch };
    setS(next);
    apply(next); // live preview
    setStatus("");
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        localStorage.setItem(READER_KEY, JSON.stringify(s));
        start(async () => {
          const r = await saveReaderSettings(s);
          setStatus(r.ok ? t("saved") : t("error"));
        });
      }}
      className="grid gap-3"
    >
      <div>
        <label htmlFor="text-scale" className={labelClass}>
          {t("textSize")}: {s.textScale}%
        </label>
        <input
          id="text-scale"
          type="range"
          min={80}
          max={200}
          step={10}
          value={s.textScale}
          onChange={(e) => update({ textScale: Number(e.target.value) })}
          className="mt-2 w-full accent-ink-blue"
        />
      </div>
      <Checkbox label={t("highContrast")} checked={s.highContrast} onChange={(e) => update({ highContrast: e.target.checked })} />
      <Checkbox label={t("dyslexiaFont")} checked={s.dyslexiaFont} onChange={(e) => update({ dyslexiaFont: e.target.checked })} />
      <Checkbox label={t("reduceMotion")} checked={s.reduceMotion} onChange={(e) => update({ reduceMotion: e.target.checked })} />
      <div className="flex items-center gap-4">
        <Button type="submit" disabled={pending}>{t("saveSettings")}</Button>
        <p role="status" className="text-xs">{status}</p>
      </div>
    </form>
  );
}
