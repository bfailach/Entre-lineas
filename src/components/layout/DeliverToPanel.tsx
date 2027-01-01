"use client";
import { useTranslations } from "next-intl";
import { useId, useRef, useTransition } from "react";
import { buttonClass } from "@/components/ui/Button";
import { inputClass, labelClass } from "@/components/ui/Field";
import { cx } from "@/components/ui/cx";
import { Link, usePathname } from "@/i18n/navigation";
import { DEPARTMENTS } from "@/lib/colombia";
import type { SavedPlace } from "@/lib/commerce/place";
import { chooseDeliverTo } from "./deliver-actions";
import { Disclosure } from "./Disclosure";
import { Icon } from "./icons";

type Props = { city: string; postalCode: string | null; addressId: string | null; signedIn: boolean; saved: SavedPlace[] };

const MAIN = ["Bogotá", "Medellín", "Cali", "Barranquilla", "Bucaramanga", "Cartagena", "Manizales", "Pereira"];

/** Wide screens: a control next to the logo with the panel under it. */
export function DeliverToMenu(p: Props) {
  const t = useTranslations("DeliverTo");
  const ref = useRef<HTMLDivElement>(null);
  const done = () => {
    const details = ref.current?.querySelector("details");
    if (details) details.open = false;
    details?.querySelector("summary")?.focus();
  };
  return (
    <div ref={ref} className="hidden lg:block">
      <Disclosure
        summary={
          <>
            <Icon name="pin" size={22} />
            <span>
              <span className="block text-ink">{t("title")}</span>
              <b className="block max-w-44 truncate text-[0.8125rem] font-semibold">{place(p)}</b>
            </span>
            <Icon name="chevron" size={16} className="group-open:rotate-180" />
          </>
        }
        summaryClassName="flex min-h-11 items-center gap-2 border border-transparent px-2.5 py-1 text-xs leading-snug hover:bg-sky group-open:border-ink-blue group-open:bg-sky"
        panelClassName="left-0 max-h-[75vh] w-[23.75rem] overflow-y-auto p-5"
      >
        <Choices {...p} done={done} />
      </Disclosure>
    </div>
  );
}

/** Phones and tablets: a bar under the search that opens a sheet from the bottom. */
export function DeliverToBar(p: Props) {
  const t = useTranslations("DeliverTo");
  const ref = useRef<HTMLDialogElement>(null);
  const close = () => ref.current?.close();
  return (
    <div className="lg:hidden">
      <button type="button" aria-haspopup="dialog" onClick={() => ref.current?.showModal()} className="flex min-h-11 w-full cursor-pointer items-center gap-2 bg-sky px-4 text-left text-sm md:px-8">
        <Icon name="pin" />
        <span className="min-w-0 truncate">{t("title")} <b className="font-semibold">{place(p)}</b></span>
        <Icon name="chevron" size={16} />
      </button>
      <dialog
        ref={ref}
        aria-label={t("title")}
        onClick={(e) => {
          if (e.target === e.currentTarget || (e.target as HTMLElement).closest("a")) close(); // the backdrop, or a link followed
        }}
        className="bottom-sheet mx-auto mb-0 mt-auto max-h-[85dvh] w-full max-w-[560px] overflow-y-auto bg-paper p-0 text-ink-blue backdrop:bg-ink/50 lg:hidden"
      >
        <div className="relative px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-6">
          <button type="button" onClick={close} aria-label={t("close")} className="absolute right-2 top-3 flex size-11 items-center justify-center">
            <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
          <Choices {...p} done={close} />
        </div>
      </dialog>
    </div>
  );
}

const place = (p: Props) => [p.city, p.postalCode].filter(Boolean).join(" ");

function Choices({ city, addressId, signedIn, saved, done }: Props & { done: () => void }) {
  const t = useTranslations("DeliverTo");
  const id = useId();
  const path = usePathname();
  const [pending, start] = useTransition();
  const choose = (form: FormData) =>
    start(async () => {
      await chooseDeliverTo(form);
      done();
    });
  const heading = "pr-10 text-2xl font-medium leading-tight lg:pr-0";
  const add = (
    <Link href="/account/addresses" className="mt-2 flex min-h-12 items-center gap-2.5 border border-dashed border-ink-blue px-3.5 text-sm font-semibold no-underline hover:bg-sky">
      <Icon name="plus" size={18} />
      {t("add")}
    </Link>
  );

  if (saved.length > 0) {
    return (
      <>
        <h2 className={heading}>{t("title")}</h2>
        <form action={choose} aria-busy={pending} className="mt-3.5 grid gap-2">
          {saved.map((a) => {
            const on = a.id === addressId;
            return (
              <button
                key={a.id}
                type="submit"
                name="place"
                value={a.id}
                aria-pressed={on}
                disabled={pending}
                className={cx("flex w-full cursor-pointer gap-3 border px-3.5 py-3 text-left text-sm leading-normal text-ink disabled:cursor-wait", on ? "border-ink-blue bg-sky" : "border-hairline bg-card hover:border-ink-blue")}
              >
                <span aria-hidden="true" className={cx("mt-0.5 size-[18px] shrink-0 rounded-full border-ink-blue bg-card", on ? "border-[6px]" : "border-[1.5px]")} />
                <span className="min-w-0 break-words">
                  <b className="block font-semibold">{a.label ?? a.recipientName}</b>
                  {a.street}
                  <br />
                  {a.city} {a.postalCode}
                </span>
              </button>
            );
          })}
        </form>
        {add}
        <p className="mt-3.5 text-[0.8125rem] leading-normal text-ink">{t("note")}</p>
      </>
    );
  }

  return (
    <>
      <h2 className={heading}>{t("where")}</h2>
      {signedIn ? (
        add
      ) : (
        <>
          <p className="mt-1.5 text-sm leading-normal text-ink">{t("signInLead")}</p>
          <Link href={{ pathname: "/sign-in", query: { next: path } }} className={buttonClass("primary", "mt-3.5 w-full")}>{t("signIn")}</Link>
        </>
      )}
      <p className="my-4 flex items-center gap-3 text-[0.8125rem] text-ink before:h-px before:flex-1 before:bg-hairline after:h-px after:flex-1 after:bg-hairline">{t("orCity")}</p>
      <form action={choose} aria-busy={pending}>
        <label htmlFor={id} className={labelClass}>{t("city")}</label>
        <div className="mt-1.5 flex gap-2">
          <select key={city} id={id} name="place" defaultValue={city} className={cx(inputClass, "min-w-0")}>
            <optgroup label={t("mainCities")}>
              {MAIN.map((c) => <option key={c}>{c}</option>)}
            </optgroup>
            {DEPARTMENTS.map((d) => {
              const rest = d.cities.filter((c) => !MAIN.includes(c));
              return rest.length > 0 && (
                <optgroup key={d.name} label={d.name}>
                  {rest.map((c) => <option key={c}>{c}</option>)}
                </optgroup>
              );
            })}
          </select>
          <button type="submit" disabled={pending} className={buttonClass("ghost", "shrink-0")}>{t("use")}</button>
        </div>
        <p className="mt-2 text-[0.8125rem] leading-normal text-ink">{t("townHint")}</p>
      </form>
      <p className="mt-3.5 border-t border-hairline pt-3.5 text-[0.8125rem] leading-normal text-ink">{t("noteCity")}</p>
    </>
  );
}
