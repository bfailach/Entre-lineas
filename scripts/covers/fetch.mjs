/**
 * Downloads public-domain cover art from Wikimedia Commons, the Art Institute
 * of Chicago or the Metropolitan Museum of Art (both open access, CC0) into public/covers,
 * crops it to 2:3 at 600×900 and writes public/covers/credits.json.
 *
 *   node scripts/covers/fetch.mjs            # every slug in sources.json
 *   node scripts/covers/fetch.mjs hamlet     # just these slugs
 *
 * Needs network access (Node's fetch: NODE_USE_ENV_PROXY=1 behind a proxy) to the
 * source hosts: commons/upload.wikimedia.org, api.artic.edu and www.artic.edu,
 * collectionapi.metmuseum.org and images.metmuseum.org.
 * A file is used only if Commons lists it as public domain or CC0; anything
 * else is skipped and reported, and the book keeps its drawn cover.
 * Then run `npm run db:seed` so editions pick up the new covers.
 */
import { readFile, writeFile, mkdir } from "node:fs/promises";
import sharp from "sharp";

const API = "https://commons.wikimedia.org/w/api.php";
const UA = "EntreLineasCoverFetcher/1.0 (https://github.com/bfailach/entre-lineas; cover art for a book store demo)";
const root = new URL("../../", import.meta.url);
const out = new URL("public/covers/", root);
const sources = JSON.parse(await readFile(new URL("scripts/covers/sources.json", root), "utf8"));
const only = process.argv.slice(2);

const strip = (html = "") =>
  html
    .replace(/<(\w+)[^>]*display:\s*none[^>]*>[\s\S]*?<\/\1>/g, "") // hidden machine-readable labels
    .replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
const free = (license = "") => /public domain|^pd\b|^pd-|cc0/i.test(license);

/** GET with the polite User-Agent, waiting and retrying when Wikimedia asks us to slow down. */
async function get(url) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(90_000) }).catch((e) => {
      if (attempt === 4) throw e;
      return { ok: false, status: 429, headers: new Headers() }; // timed out: wait and retry
    });
    if (res.ok) return res;
    if (res.status !== 429 || attempt === 4) throw new Error(`${res.status} ${url}`);
    const wait = Number(res.headers.get("retry-after")) || 5 * 2 ** attempt;
    console.warn(`  rate limited, waiting ${wait}s`);
    await new Promise((r) => setTimeout(r, wait * 1000));
  }
}

async function api(params) {
  const url = `${API}?${new URLSearchParams({ format: "json", formatversion: "2", origin: "*", ...params })}`;
  return (await get(url)).json();
}

async function info(titles) {
  const data = await api({
    action: "query",
    titles: titles.map((t) => (t.startsWith("File:") ? t : `File:${t}`)).join("|"),
    prop: "imageinfo",
    iiprop: "url|extmetadata|mime",
    iiurlwidth: "1200",
  });
  return (data.query?.pages ?? []).filter((p) => p.imageinfo?.[0]);
}

async function candidates(src) {
  const pages = src.files?.length ? await info(src.files) : [];
  // Keep the order given in sources.json.
  pages.sort((a, b) => src.files.indexOf(a.title.slice(5)) - src.files.indexOf(b.title.slice(5)));
  if (src.search) {
    const found = await api({ action: "query", list: "search", srsearch: `${src.search} filetype:bitmap`, srnamespace: "6", srlimit: "8" });
    const titles = (found.query?.search ?? []).map((r) => r.title);
    if (titles.length) pages.push(...(await info(titles)));
  }
  return pages;
}

/** An Art Institute of Chicago artwork, if it is public domain. */
async function fromAic(id) {
  const a = (await (await get(`https://api.artic.edu/api/v1/artworks/${id}?fields=id,title,artist_title,artist_display,date_display,image_id,is_public_domain`)).json()).data;
  if (!a?.is_public_domain || !a.image_id) return null;
  const image = (w) => `https://www.artic.edu/iiif/2/${a.image_id}/full/${w},/0/default.jpg`;
  return {
    urls: [image(1686), image(843)],
    credit: { title: a.title, artist: a.artist_title ?? a.artist_display?.split("\n")[0] ?? "Unknown", year: a.date_display ?? "", license: "Public domain (CC0), Art Institute of Chicago", source: `https://www.artic.edu/artworks/${a.id}` },
  };
}

/** A Metropolitan Museum of Art object, if it is public domain. */
async function fromMet(id) {
  const o = await (await get(`https://collectionapi.metmuseum.org/public/collection/v1/objects/${id}`)).json();
  if (!o?.isPublicDomain || !o.primaryImage) return null;
  return {
    urls: [o.primaryImage],
    credit: { title: o.title, artist: o.artistDisplayName || "Unknown", year: o.objectDate ?? "", license: "Public domain (CC0), The Metropolitan Museum of Art", source: o.objectURL },
  };
}

/** A Commons file, if Commons lists it as public domain or CC0. */
async function fromCommons(src) {
  const pages = await candidates(src);
  const page = pages.find((p) => free(p.imageinfo[0].extmetadata?.LicenseShortName?.value) && /jpeg|png|tiff/.test(p.imageinfo[0].mime));
  if (!page) return null;
  const ii = page.imageinfo[0];
  const meta = ii.extmetadata ?? {};
  return {
    urls: [ii.url], // the original on upload.wikimedia.org; sharp resizes it
    credit: {
      title: strip(meta.ObjectName?.value) || page.title.slice(5).replace(/\.\w+$/, ""),
      artist: strip(meta.Artist?.value) || "Unknown",
      year: strip(meta.DateTimeOriginal?.value),
      license: strip(meta.LicenseShortName?.value),
      source: ii.descriptionurl,
    },
  };
}

async function download(urls) {
  for (const [i, url] of urls.entries()) {
    try {
      return Buffer.from(await (await get(url)).arrayBuffer());
    } catch (e) {
      if (i === urls.length - 1) throw e;
    }
  }
}

async function save() {
  const sorted = Object.fromEntries(Object.entries(credits).sort(([a], [b]) => a.localeCompare(b)));
  await writeFile(new URL("credits.json", out), `${JSON.stringify(sorted, null, 2)}\n`);
}

const credits = JSON.parse(await readFile(new URL("credits.json", out), "utf8").catch(() => "{}"));
await mkdir(out, { recursive: true });
const skipped = [];

for (const [slug, src] of Object.entries(sources)) {
  if (slug.startsWith("_") || (only.length && !only.includes(slug))) continue;
  if (!only.length && credits[slug]) continue; // already fetched; name a slug to fetch it again
  const art = src.aic ? await fromAic(src.aic) : src.met ? await fromMet(src.met) : await fromCommons(src);
  if (!art) {
    skipped.push(slug);
    console.warn(`✗ ${slug}: no public-domain image found`);
    continue;
  }
  const buf = await download(art.urls);
  let picture = sharp(buf);
  if (src.crop) {
    const { width, height } = await picture.metadata();
    const [left, top, w, h] = src.crop;
    picture = picture.extract({ left: Math.round(left * width), top: Math.round(top * height), width: Math.round(w * width), height: Math.round(h * height) });
  }
  await picture.resize(600, 900, { fit: "cover", position: sharp.strategy.attention }).jpeg({ quality: 82, mozjpeg: true }).toFile(new URL(`${slug}.jpg`, out).pathname);
  credits[slug] = { ...art.credit, ...(src.title && { title: src.title }), ...(src.year && { year: src.year }) };
  console.log(`✓ ${slug}: ${credits[slug].title}, ${credits[slug].artist} (${credits[slug].license})`);
  await save();
  await new Promise((r) => setTimeout(r, 1000)); // be gentle with the servers
}

await save();
if (skipped.length) console.warn(`\nNo art for: ${skipped.join(", ")}. Those books keep their drawn covers.`);
