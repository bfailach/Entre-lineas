"use client";
import { useTranslations } from "next-intl";
import { Fragment, Suspense, useRef, type ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { AccountLink } from "./AccountLink";
import { HELP_LINKS } from "./help-links";
import { Icon } from "./icons";
import { LocaleSwitcherPlain, LocaleSwitcherWithQuery } from "./LocaleSwitcher";

/**
 * The phone menu (under 768 px): a button with three lines that opens a
 * panel from the left with every section of the shop, the reader's account
 * and the language. A native modal <dialog>, so focus stays inside it and
 * Escape closes it; a tap outside the panel or on a link closes it too.
 */
export function PhoneMenu() {
  const t = useTranslations("Menu");
  const th = useTranslations("Header");
  const tp = useTranslations("HelpMenu");
  const ref = useRef<HTMLDialogElement>(null);
  const close = () => ref.current?.close();

  const item = "flex min-h-12 items-center border-b border-paper/15 text-[0.8125rem] uppercase tracking-[0.1em] text-paper no-underline hover:text-sky";
  const link = (href: Parameters<typeof Link>[0]["href"], label: ReactNode) => (
    <li>
      <Link href={href} className={item} onClick={close}>
        {label}
      </Link>
    </li>
  );

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={t("open")}
        onClick={() => ref.current?.showModal()}
        className="-ml-2 flex size-11 items-center justify-center text-ink-blue md:hidden"
      >
        <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
      </button>
      <dialog
        ref={ref}
        aria-label={t("label")}
        onClick={(e) => {
          if (e.target === e.currentTarget) close(); // the backdrop
        }}
        className="phone-menu on-dark m-0 h-dvh max-h-none w-[min(86vw,340px)] max-w-none bg-deep p-0 text-paper backdrop:bg-ink/50 md:hidden"
      >
        <div className="flex h-full flex-col px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold tracking-[0.06em]">ENTRE LÍNEAS</span>
            <button type="button" onClick={close} aria-label={t("close")} className="-mr-2 flex size-11 items-center justify-center text-paper">
              <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
          <nav aria-label={t("label")} className="mt-3 flex-1 overflow-y-auto">
            <ul>
              {link("/", t("home"))}
              {link("/books", th("allBooks"))}
              {link({ pathname: "/books", query: { type: "new" } }, th("new"))}
              {link({ pathname: "/books", query: { type: "used" } }, th("used"))}
              {link({ pathname: "/books", query: { notes: "1" } }, th("withNotes"))}
            </ul>
            <ul className="mt-6">
              {link("/saved", th("saved"))}
              {link("/cart", th("cart"))}
              <li>
                <AccountLink className={item} onClick={close} />
              </li>
              {link("/sell", th("sell"))}
            </ul>
            <h2 className="mt-7 text-xl font-medium">{tp("title")}</h2>
            <ul className="mt-1">
              {HELP_LINKS.map((l) => (
                <Fragment key={l.key}>{link(l.href, <><Icon name={l.icon} className="mr-3" />{tp(l.key)}</>)}</Fragment>
              ))}
              {link("/help", <><Icon name="chat" className="mr-3" />{tp("assistant")}</>)}
            </ul>
          </nav>
          {/* A click on either language follows a link, so the panel closes with it. */}
          <div onClick={(e) => (e.target as HTMLElement).closest("a") && close()} className="mt-5 [&_[role=group]]:border-paper/60 [&_a]:min-h-11 [&_a]:min-w-12 [&_a[aria-current]]:bg-paper [&_a[aria-current]]:text-deep [&_a:not([aria-current])]:text-paper">
            <Suspense fallback={<LocaleSwitcherPlain />}>
              <LocaleSwitcherWithQuery />
            </Suspense>
          </div>
        </div>
      </dialog>
    </>
  );
}
