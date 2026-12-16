"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "@/i18n/navigation";

type Suggestions = {
  books: { slug: string; title: string; titleEs?: string | null; authors: string | null; authorsEs?: string | null }[];
  authors: { slug: string; name: string; nameEs?: string | null }[];
  publishers: { slug: string; name: string }[];
};
type Option = { id: string; href: string; label: string; detail?: string; group: "books" | "authors" | "publishers" };

/**
 * The header search input as an ARIA combobox: suggestions appear as you type,
 * arrow keys move through them, Enter opens one, Escape closes the list, and
 * Enter with nothing highlighted searches the catalog as before.
 */
export function SearchBox({ placeholder, label }: { placeholder: string; label: string }) {
  const t = useTranslations("Header");
  const locale = useLocale();
  const router = useRouter();
  const baseId = useId();
  const listId = `${baseId}-list`;
  const [q, setQ] = useState("");
  const [data, setData] = useState<Suggestions | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return;
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/suggest?q=${encodeURIComponent(term)}`, { signal: ctrl.signal })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: Suggestions | null) => {
          if (!d) return;
          setData(d);
          setActive(-1);
        })
        .catch(() => {});
    }, 150);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [q]);

  const term = q.trim();
  const es = locale === "es";
  const options: Option[] =
    term.length < 2 || !data
      ? []
      : [
          ...data.books.map((b, i) => ({ id: `${baseId}-b${i}`, href: `/books/${b.slug}`, label: (es && b.titleEs) || b.title, detail: ((es && b.authorsEs) || b.authors) ?? undefined, group: "books" as const })),
          ...data.authors.map((a, i) => ({ id: `${baseId}-a${i}`, href: `/authors/${a.slug}`, label: (es && a.nameEs) || a.name, group: "authors" as const })),
          ...data.publishers.map((p, i) => ({ id: `${baseId}-p${i}`, href: `/publishers/${p.slug}`, label: p.name, group: "publishers" as const })),
        ];
  const expanded = open && options.length > 0;

  function go(o: Option) {
    setOpen(false);
    router.push(o.href);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" && options.length) {
      e.preventDefault();
      setOpen(true);
      setActive((i) => (i + 1) % options.length);
    } else if (e.key === "ArrowUp" && options.length) {
      e.preventDefault();
      setOpen(true);
      setActive((i) => (i <= 0 ? options.length - 1 : i - 1));
    } else if (e.key === "Escape") {
      if (expanded) e.preventDefault();
      setOpen(false);
      setActive(-1);
    } else if (e.key === "Enter" && expanded && active >= 0) {
      e.preventDefault();
      go(options[active]);
    }
  }

  const groups = (["books", "authors", "publishers"] as const).filter((g) => options.some((o) => o.group === g));
  const groupLabel = { books: t("suggestBooks"), authors: t("suggestAuthors"), publishers: t("suggestPublishers") };

  return (
    <div
      ref={boxRef}
      className="relative flex min-w-0 flex-1"
      onBlur={(e) => {
        if (!boxRef.current?.contains(e.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <label htmlFor="hdr-q" className="sr-only">
        {label}
      </label>
      <input
        id="hdr-q"
        name="q"
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={expanded}
        aria-controls={listId}
        aria-activedescendant={expanded && active >= 0 ? options[active].id : undefined}
        placeholder={placeholder}
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        className="min-h-11 min-w-0 flex-1 bg-transparent px-3 text-sm text-ink placeholder:text-ink/60"
      />
      <div
        id={listId}
        role="listbox"
        aria-label={t("suggestions")}
        hidden={!expanded}
        className="absolute left-0 right-0 top-full z-40 mt-px max-h-[70vh] overflow-y-auto border border-ink-blue bg-paper shadow-[4px_4px_0_var(--color-ink-blue)]"
      >
        {groups.map((g) => (
          <div key={g} role="group" aria-label={groupLabel[g]}>
            <p aria-hidden="true" className="border-b border-hairline px-3 pb-1 pt-2 text-[0.6875rem] uppercase tracking-[0.12em] text-ink">
              {groupLabel[g]}
            </p>
            {options
              .filter((o) => o.group === g)
              .map((o) => {
                const i = options.indexOf(o);
                return (
                  <a
                    key={o.id}
                    id={o.id}
                    role="option"
                    aria-selected={i === active}
                    href={`/${locale}${o.href}`}
                    tabIndex={-1}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={(e) => {
                      e.preventDefault();
                      go(o);
                    }}
                    onMouseEnter={() => setActive(i)}
                    className={`block px-3 py-2 text-sm no-underline ${i === active ? "bg-ink-blue text-paper hover:text-paper" : "text-ink"}`}
                  >
                    {o.label}
                    {o.detail && <span className="sr-only">, </span>}
                    {o.detail && <span className={`ml-2 text-xs ${i === active ? "text-paper" : "text-ink/80"}`}>{o.detail}</span>}
                  </a>
                );
              })}
          </div>
        ))}
      </div>
      <p className="sr-only" aria-live="polite">
        {expanded ? t("suggestionCount", { count: options.length }) : ""}
      </p>
    </div>
  );
}
