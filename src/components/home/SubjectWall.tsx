import { useLocale, useTranslations } from "next-intl";
import { cx } from "@/components/ui/cx";
import { Link } from "@/i18n/navigation";
import { Art, type ArtName } from "./Art";

type Category = { id: string; slug: string; nameEn: string; nameEs: string };
type Tile = { art: ArtName | "socrates"; position: string; band: string; area: string; small?: boolean; sizes: string };

const wide = "(min-width: 1280px) 50vw, 100vw";
const half = "(min-width: 1280px) 34vw, 50vw";

/** The pictures on the wall, in reading order, each with its place from 1280 px. Narrower screens use two columns. */
const WALL: Record<string, Tile> = {
  "classic-novels": { art: "novels", position: "50% 22%", band: "bg-deep", area: "max-md:col-span-2 md:max-lg:row-span-2 lg:[grid-area:1/1/3/6]", sizes: "(min-width: 1280px) 42vw, 100vw" },
  poetry: { art: "lark", position: "50% 12%", band: "bg-stamp", area: "lg:[grid-area:1/6/2/10]", sizes: half },
  "spanish-language-classics": { art: "toledo", position: "50% 40%", band: "bg-ink-blue", area: "lg:[grid-area:1/10/3/13]", sizes: half },
  philosophy: { art: "socrates", position: "50% 52%", band: "bg-ink", area: "lg:[grid-area:2/6/3/8]", small: true, sizes: half },
  drama: { art: "drama", position: "70% 40%", band: "bg-deep", area: "lg:[grid-area:2/8/3/10]", small: true, sizes: half },
  children: { art: "holiday", position: "45% 24%", band: "bg-ink-blue", area: "max-md:col-span-2 lg:[grid-area:3/1/4/7]", sizes: wide },
  history: { art: "battle", position: "50% 18%", band: "bg-stamp", area: "max-md:col-span-2 lg:[grid-area:3/7/4/13]", sizes: wide },
};
const order = Object.keys(WALL);

/**
 * "Browse by subject" as a museum wall: a classic painting per subject, with
 * the title band the store's covers have. A subject without a picture yet gets
 * a plain tile after them.
 */
export function SubjectWall({ categories }: { categories: Category[] }) {
  const t = useTranslations("Home");
  const es = useLocale() === "es";
  const rank = (c: Category) => (c.slug in WALL ? order.indexOf(c.slug) : order.length);
  const tiles = [...categories].sort((a, b) => rank(a) - rank(b));
  return (
    <nav aria-labelledby="subjects" className="mt-14">
      <h2 id="subjects" className="text-[1.625rem] font-medium">{t("subjects")}</h2>
      <ul className="mt-5 grid auto-rows-[13.5rem] grid-cols-2 gap-3 max-md:grid-rows-[20rem] md:auto-rows-[16rem] md:gap-4 lg:auto-rows-[12rem] lg:grid-cols-12 lg:grid-rows-[18rem_17rem_21rem]">
        {tiles.map((c) => {
          const tile = WALL[c.slug];
          return (
            <li key={c.id} className={tile?.area ?? "lg:col-span-3"}>
              <Link
                href={{ pathname: "/books", query: { cat: c.slug } }}
                className={cx("group flex h-full flex-col text-paper no-underline outline-offset-4 hover:text-paper", tile?.band ?? "bg-ink-blue")}
              >
                <span className="relative min-h-0 flex-1 overflow-hidden">
                  {tile && (
                    <span className="absolute inset-0 transition-transform duration-500 group-hover:scale-[1.03]">
                      {tile.art === "socrates" ? (
                        // The same painting as the cover of La República.
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src="/covers/la-republica.jpg" alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" style={{ objectPosition: tile.position }} />
                      ) : (
                        <Art name={tile.art} position={tile.position} sizes={tile.sizes} />
                      )}
                    </span>
                  )}
                </span>
                <span className={cx("block border-t-4 border-paper px-3 pb-3 pt-2.5", !tile?.small && "lg:px-[1.125rem] lg:pb-4 lg:pt-3")}>
                  <span className={cx("block font-display font-medium leading-[1.1] tracking-[-0.01em] group-hover:underline", c.slug === order[0] ? "text-2xl lg:text-[2rem]" : tile?.small ? "text-lg" : "text-lg lg:text-2xl")}>
                    {es ? c.nameEs : c.nameEn}
                  </span>
                  {tile && !tile.small && (
                    <span className={cx("mt-1 block text-[0.8125rem] leading-snug", !tile.area.startsWith("max-md:col-span-2") && "max-md:hidden")}>
                      {t(`subjectLine.${c.slug as "poetry"}`)}
                    </span>
                  )}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-xs leading-relaxed text-ink">{t("paintings")}</p>
    </nav>
  );
}
