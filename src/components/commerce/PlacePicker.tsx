"use client";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { FieldError, inputClass, labelClass } from "@/components/ui/Field";
import { cx } from "@/components/ui/cx";
import { DEPARTMENTS } from "@/lib/colombia";

const OTHER = "__other";

/**
 * Department, then city, as two lists for the shipping address. The city list
 * follows the department; a town that is not listed can be typed in.
 */
export function PlacePicker({ cityError }: { cityError?: string }) {
  const t = useTranslations("Checkout");
  const id = useId();
  const [dept, setDept] = useState("Bogotá D.C.");
  const cities = DEPARTMENTS.find((d) => d.name === dept)?.cities ?? [];
  const [city, setCity] = useState(cities[0] ?? "");
  const other = city === OTHER;
  const errId = cityError ? `${id}-err` : undefined;

  return (
    <>
      <div>
        <label htmlFor={`${id}-dept`} className={labelClass}>{t("region")}</label>
        <select
          id={`${id}-dept`}
          name="region"
          autoComplete="address-level1"
          required
          value={dept}
          onChange={(e) => {
            setDept(e.target.value);
            setCity(DEPARTMENTS.find((d) => d.name === e.target.value)?.cities[0] ?? OTHER);
          }}
          className={cx(inputClass, "mt-1.5")}
        >
          {DEPARTMENTS.map((d) => (
            <option key={d.name} value={d.name}>{d.name}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor={`${id}-city`} className={labelClass}>{t("city")}</label>
        <select
          id={`${id}-city`}
          name={other ? undefined : "city"}
          autoComplete="address-level2"
          required
          value={city}
          onChange={(e) => setCity(e.target.value)}
          aria-describedby={errId}
          aria-invalid={cityError ? true : undefined}
          className={cx(inputClass, "mt-1.5")}
        >
          {cities.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
          <option value={OTHER}>{t("otherCity")}</option>
        </select>
        {other && (
          <>
            <label htmlFor={`${id}-other`} className="sr-only">{t("otherCityLabel")}</label>
            <input
              id={`${id}-other`}
              name="city"
              required
              minLength={2}
              maxLength={80}
              autoComplete="address-level2"
              placeholder={t("otherCityLabel")}
              className={cx(inputClass, "mt-2")}
            />
          </>
        )}
        {cityError && <FieldError id={errId}>{cityError}</FieldError>}
      </div>
    </>
  );
}
