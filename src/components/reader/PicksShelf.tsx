import { getTranslations } from "next-intl/server";
import { BookShelf } from "@/components/book/BookCard";
import { getSession } from "@/lib/auth/session";
import { picksFor } from "@/lib/reader/recommendations";

/** "Picked for you" from the reader's purchases and saves. Renders nothing for guests or new readers. */
export async function PicksShelf({ limit = 6, className, buy }: { limit?: number; className?: string; buy?: boolean }) {
  const session = await getSession();
  if (!session) return null;
  const picks = await picksFor(session.user.id, limit);
  if (picks.length === 0) return null;
  const t = await getTranslations("Picks");
  const reasons = [...new Set(picks.map((p) => p.reason))];
  return (
    <section aria-labelledby="picks" className={className}>
      <h2 id="picks" className="text-[1.625rem] font-medium">{t("title")}</h2>
      <p className="mt-1 text-xs">{reasons.map((r) => t(`reason.${r as "similar"}`)).join(" · ")}</p>
      <div className="mt-5">
        <BookShelf books={picks} buy={buy} />
      </div>
    </section>
  );
}
