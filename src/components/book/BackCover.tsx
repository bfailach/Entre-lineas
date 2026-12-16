import { formatIsbn } from "@/lib/text";

export function BackCover({
  text,
  quote,
  isbn13,
  publisher,
  imageUrl,
}: {
  text: string | null;
  quote: string | null;
  isbn13: string;
  publisher: { name: string; city: string | null } | null;
  imageUrl?: string | null;
}) {
  return (
    <div className="relative flex h-full flex-col justify-between border border-ink-blue bg-paper p-7 text-ink">
      {imageUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imageUrl} alt="" draggable={false} className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-10" />
      )}
      <p className="relative text-[0.8125rem] leading-relaxed">{text}</p>
      {quote && <p className="relative text-xs leading-relaxed text-ink-blue">{quote}</p>}
      <div className="relative flex items-end justify-between gap-3">
        <p className="text-[0.625rem] uppercase tracking-[0.1em]">
          ISBN {formatIsbn(isbn13)}
          {publisher && (
            <>
              <br />
              {publisher.name}
              {publisher.city ? ` · ${publisher.city}` : ""}
            </>
          )}
        </p>
        <div aria-hidden="true" className="barcode h-11 w-28 shrink-0" />
      </div>
    </div>
  );
}
