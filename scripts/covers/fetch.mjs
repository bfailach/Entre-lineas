/**
 * Downloads public-domain cover art from Wikimedia Commons into public/covers,
 * crops it to 2:3 at 600×900 and writes public/covers/credits.json.
 *
 *   node scripts/covers/fetch.mjs            # every slug in sources.json
 *   node scripts/covers/fetch.mjs hamlet     # just these slugs
 *
 * Needs network access to commons.wikimedia.org and upload.wikimedia.org.
 * A file is used only if Commons lists it as public domain or CC0; anything
 * else is skipped and reported, and the book keeps its drawn cover.
 * Then run `npm run db:seed` so editions pick up the new covers.
 */
import { readFile, writeFile, mkdir } from "node:fs/promises";
import sharp from "sharp";

const API = "https://commons.wikimedia.org/w/api.php";
const UA = "EntreLineasCoverFetcher/1.0 (static cover art for a book store demo)";
const root = new URL("../../", import.meta.url);
const out = new URL("public/covers/", root);
const sources = JSON.parse(await readFile(new URL("scripts/covers/sources.json", root), "utf8"));
const only = process.argv.slice(2);

const strip = (html = "") => html.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
const free = (license = "") => /public domain|^pd\b|^pd-|cc0/i.test(license);

async function api(params) {
  const url = `${API}?${new URLSearchParams({ format: "json", formatversion: "2", origin: "*", ...params })}`;
  const res = await fetch(url, { headers: { "User-Agent": UA } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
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

const credits = JSON.parse(await readFile(new URL("credits.json", out), "utf8").catch(() => "{}"));
await mkdir(out, { recursive: true });
const skipped = [];

for (const [slug, src] of Object.entries(sources)) {
  if (slug.startsWith("_") || (only.length && !only.includes(slug))) continue;
  const pages = await candidates(src);
  const page = pages.find((p) => free(p.imageinfo[0].extmetadata?.LicenseShortName?.value) && /jpeg|png|tiff/.test(p.imageinfo[0].mime));
  if (!page) {
    skipped.push(slug);
    console.warn(`✗ ${slug}: no public-domain file found`);
    continue;
  }
  const ii = page.imageinfo[0];
  const meta = ii.extmetadata ?? {};
  const res = await fetch(ii.thumburl ?? ii.url, { headers: { "User-Agent": UA } });
  if (!res.ok) throw new Error(`${res.status} downloading ${page.title}`);
  const buf = Buffer.from(await res.arrayBuffer());
  await sharp(buf).resize(600, 900, { fit: "cover", position: sharp.strategy.attention }).jpeg({ quality: 82, mozjpeg: true }).toFile(new URL(`${slug}.jpg`, out).pathname);
  credits[slug] = {
    title: strip(meta.ObjectName?.value) || page.title.slice(5).replace(/\.\w+$/, ""),
    artist: strip(meta.Artist?.value) || "Unknown",
    year: strip(meta.DateTimeOriginal?.value),
    license: strip(meta.LicenseShortName?.value),
    source: ii.descriptionurl,
  };
  console.log(`✓ ${slug}: ${page.title} (${credits[slug].license})`);
}

const sorted = Object.fromEntries(Object.entries(credits).sort(([a], [b]) => a.localeCompare(b)));
await writeFile(new URL("credits.json", out), `${JSON.stringify(sorted, null, 2)}\n`);
if (skipped.length) console.warn(`\nNo art for: ${skipped.join(", ")}. Those books keep their drawn covers.`);
