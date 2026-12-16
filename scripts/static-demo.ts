/**
 * Builds a static, browse-only demo of the shop for GitHub Pages.
 *
 * It opens the running app (npm run start, seeded database) in a headless
 * browser, walks the public pages in both languages, and saves each page as it
 * looks once loaded, without the app's JavaScript. Links are rewritten to the
 * saved files; features that need the server (sign-in, cart, checkout, the
 * assistant, filters) are marked so a small script can explain they are off.
 *
 *   npm run demo:static -- --base=/Entre-lineas --out=demo-out
 */
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { chromium, type Page } from "@playwright/test";

const arg = (name: string, fallback: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1] ?? fallback;
const ORIGIN = arg("origin", "http://localhost:3000");
const BASE = arg("base", "").replace(/\/$/, "");
const OUT = arg("out", "demo-out");
const MAX_PAGES = Number(arg("max", "400"));

const START = ["/en", "/es", "/en/books", "/es/books", "/en/help", "/es/help"];
/** Sections that need a signed-in reader or the server. */
const SERVER_ONLY = /^\/(en|es)\/(sign-in|account|cart|checkout|admin|sell|saved|lists|receipts|pay)(\/|$)/;

/** Where a page URL is saved: "/en/books?type=used" -> "en/books/q-type-used/index.html". */
function fileFor(url: URL): string {
  const path = url.pathname.replace(/^\/+|\/+$/g, "");
  const q = url.search ? `q-${url.search.slice(1).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}` : "";
  return [path, q, "index.html"].filter(Boolean).join("/");
}
const hrefFor = (url: URL) => `${BASE}/${fileFor(url).replace(/index\.html$/, "")}`;
const key = (url: URL) => url.pathname.replace(/\/$/, "") + url.search;

function normalize(raw: string, from: URL): URL | null {
  if (!raw || raw.startsWith("#") || /^(mailto|tel|javascript):/i.test(raw)) return null;
  const u = new URL(raw, from);
  if (u.origin !== new URL(ORIGIN).origin) return null;
  u.hash = "";
  u.searchParams.sort();
  return u;
}

async function main() {
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const context = await browser.newContext({ locale: "en-US", timezoneId: "America/Bogota", viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();

  const queue = START.map((p) => new URL(p, ORIGIN));
  const seen = new Set(queue.map(key));
  const pages = new Map<string, { url: URL; html: string; links: string[] }>();

  while (queue.length && pages.size < MAX_PAGES) {
    const url = queue.shift()!;
    const res = await page.goto(url.href, { waitUntil: "load" });
    if (!res || res.status() >= 400) continue;
    await settled(page);
    const final = new URL(page.url());
    if (SERVER_ONLY.test(final.pathname)) continue;
    const { html, links } = await page.evaluate(() => {
      document.querySelectorAll("script, link[rel=preload][as=script], link[rel=modulepreload], next-route-announcer").forEach((n) => n.remove());
      const links = [...document.querySelectorAll("a[href]")].map((a) => a.getAttribute("href")!);
      return { html: "<!DOCTYPE html>\n" + document.documentElement.outerHTML, links };
    });
    pages.set(key(url), { url, html, links });
    for (const l of links) {
      const u = normalize(l, url);
      if (!u || SERVER_ONLY.test(u.pathname) || u.pathname.startsWith("/api") || u.pathname.startsWith("/_next")) continue;
      // Only the catalog's query views are worth keeping; elsewhere a query adds nothing.
      if (u.search && !/^\/(en|es)\/books\/?$/.test(u.pathname)) u.search = "";
      if (u.searchParams.has("page") && Number(u.searchParams.get("page")) > 3) continue;
      if (!seen.has(key(u))) {
        seen.add(key(u));
        queue.push(u);
      }
    }
    console.log(`  ${pages.size} saved, ${queue.length} queued: ${key(url)}`);
  }

  // The not-found page, for GitHub Pages' 404.
  await page.goto(new URL("/en/this-page-is-not-here", ORIGIN).href, { waitUntil: "load" });
  await settled(page);
  const notFound = await page.evaluate(() => {
    document.querySelectorAll("script, link[rel=preload][as=script], link[rel=modulepreload], next-route-announcer").forEach((n) => n.remove());
    return "<!DOCTYPE html>\n" + document.documentElement.outerHTML;
  });

  // Search index for the demo's client-side search box.
  const books = new Map<string, { slug: string; title: string; by: string }>();
  for (const { url, html } of pages.values()) {
    const m = url.pathname.match(/^\/en\/books\/([^/]+)$/);
    if (!m) continue;
    const title = html.match(/<h1[^>]*id="book-title"[^>]*>([^<]+)</)?.[1] ?? m[1]!;
    const by = html.match(/<a[^>]*href="\/en\/authors\/[^"]+"[^>]*>([^<]+)</)?.[1] ?? "";
    books.set(m[1]!, { slug: m[1]!, title: decode(title), by: decode(by) });
  }
  await browser.close();

  const rewrite = (html: string, from: URL) => {
    let out = html.replace(/\s(href|src|action)="([^"]*)"/g, (all, attr: string, value: string) => {
      if (attr === "href" && /^(https?:)?\/\//.test(value) && !value.startsWith(ORIGIN)) return all;
      if (value.startsWith("/_next/") || value.startsWith("/favicon")) return ` ${attr}="${BASE}${value.replace(/\?.*$/, "")}"`;
      // Files copied from public/ (cover art, icons): keep them, under the base path.
      if (/^\/[^?#]*\.(jpe?g|png|webp|svg|ico|json|txt)(\?|$)/i.test(value)) return ` ${attr}="${BASE}${value.replace(/\?.*$/, "")}"`;
      const u = value.startsWith("/") || value.startsWith(ORIGIN) ? normalize(value, from) : null;
      if (!u) return all;
      if (u.search && !/^\/(en|es)\/books\/?$/.test(u.pathname)) u.search = "";
      if (SERVER_ONLY.test(u.pathname) || u.pathname.startsWith("/api")) return ` ${attr}="#" data-demo-only=""`;
      if (attr === "action") return ` ${attr}="${hrefFor(new URL(u.pathname, ORIGIN))}"`;
      if (!pages.has(key(u))) {
        const plain = new URL(u.pathname, ORIGIN);
        return pages.has(key(plain)) ? ` ${attr}="${hrefFor(plain)}"` : ` ${attr}="#" data-demo-only=""`;
      }
      return ` ${attr}="${hrefFor(u)}${value.includes("#") ? value.slice(value.indexOf("#")) : ""}"`;
    });
    // Responsive covers list local files in srcset: put them under the base path too.
    out = out.replace(/\ssrcset="([^"]*)"/gi, (_all, list: string) => ` srcset="${list.replace(/(^|,\s*)\//g, `$1${BASE}/`)}"`);
    out = out.replace(/(<link[^>]*hrefLang="[^"]*"[^>]*href=")[^"]*"/gi, `$1#"`);
    const lang = from.pathname.startsWith("/es") ? "es" : "en";
    const banner =
      lang === "es"
        ? "Demostración: solo para explorar. Iniciar sesión, el carrito, el pago, los filtros y el asistente funcionan en la tienda completa."
        : "Demo: browsing only. Sign-in, the cart, checkout, filters and the assistant work in the full store.";
    out = out.replace(/<body([^>]*)>/, `<body$1><p class="demo-banner" role="note">${banner}</p>`);
    out = out.replace("</head>", `<link rel="stylesheet" href="${BASE}/demo/demo.css"><script defer src="${BASE}/demo/demo.js"></script></head>`);
    return out;
  };

  for (const { url, html } of pages.values()) write(join(OUT, fileFor(url)), rewrite(html, url));
  write(join(OUT, "404.html"), rewrite(notFound, new URL("/en", ORIGIN)));
  write(join(OUT, "index.html"), `<!DOCTYPE html><meta charset="utf-8"><title>Entre líneas</title><meta http-equiv="refresh" content="0; url=${BASE}/en/"><a href="${BASE}/en/">Entre líneas</a>`);
  write(join(OUT, "demo", "search.json"), JSON.stringify([...books.values()]));
  write(join(OUT, ".nojekyll"), "");
  cpSync("scripts/static-demo", join(OUT, "demo"), { recursive: true });

  // Next's CSS and fonts, with their URLs moved under the base path.
  cpSync(".next/static", join(OUT, "_next", "static"), { recursive: true });
  for (const f of walk(join(OUT, "_next", "static"))) {
    if (!f.endsWith(".css")) continue;
    write(f, readFileSync(f, "utf8").replace(/url\((["']?)\/_next\//g, `url($1${BASE}/_next/`));
  }
  const favicon = await fetch(new URL("/favicon.ico", ORIGIN)).then((r) => (r.ok ? r.arrayBuffer() : null));
  if (favicon) writeFileSync(join(OUT, "favicon.ico"), Buffer.from(favicon));
  if (existsSync("public")) cpSync("public", OUT, { recursive: true });

  console.log(`Saved ${pages.size} pages and ${books.size} books to ${OUT}/ for ${BASE || "/"}.`);
}

/** Waits until streamed sections have replaced their loading placeholders. */
async function settled(page: Page) {
  await page
    .waitForFunction(() => !document.querySelector('template[id^="B:"], [aria-busy="true"]'), undefined, { timeout: 8000 })
    .catch(() => console.warn(`  still loading after 8 s: ${page.url()}`));
}

function decode(s: string): string {
  return s.replace(/&amp;/g, "&").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim();
}
function write(file: string, data: string) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, data);
}
function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
