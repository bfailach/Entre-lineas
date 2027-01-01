import credits from "../../../public/art/credits.json";

export type ArtName = keyof typeof credits;

/**
 * A public-domain picture from public/art (credits.json says where each one
 * comes from), in two sizes. Fills its box, which must be positioned. Decorative unless it has an alt.
 */
export function Art({ name, alt = "", position = "50% 50%", sizes, eager }: { name: ArtName; alt?: string; position?: string; sizes: string; eager?: boolean }) {
  return (
    // Local files; a plain img keeps the CSP simple, as for the covers.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/art/${name}.webp`}
      srcSet={`/art/sm/${name}.webp 640w, /art/${name}.webp ${credits[name].width}w`}
      sizes={sizes}
      alt={alt}
      loading={eager ? "eager" : "lazy"}
      fetchPriority={eager ? "high" : undefined}
      decoding="async"
      className="absolute inset-0 h-full w-full object-cover"
      style={{ objectPosition: position }}
    />
  );
}
