import { expect, test } from "@playwright/test";

test("redirects to a locale and switches language keeping the query", async ({ page }) => {
  await page.goto("/books?type=used");
  await expect(page).toHaveURL(/\/en\/books\?type=used/);
  const es = page.getByRole("group", { name: /Language/ }).getByRole("link", { name: "es" });
  await expect(es).toHaveAttribute("href", /type=used/); // the static shell links home until the query streams in
  await es.click();
  await expect(page).toHaveURL(/\/es\/books\?type=used/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Catálogo");
});

test("search finds a book by author without accents and by ISBN", async ({ page }) => {
  await page.goto("/en");
  await page.getByRole("combobox", { name: "Search", exact: true }).fill("emily bront");
  await page.getByRole("combobox", { name: "Search", exact: true }).press("Enter");
  await expect(page).toHaveURL(/q=emily\+bront/);
  await expect(page.getByRole("link", { name: /Wuthering Heights/ }).first()).toBeVisible();
  await page.goto("/en/books?q=978-958-10-0000-5");
  await expect(page.getByRole("heading", { level: 2, name: "The Republic" })).toBeVisible();
});

test("filters narrow results and chips remove them", async ({ page }) => {
  await page.goto("/en/books");
  const status = page.getByRole("status").filter({ hasText: "prices in COP" });
  const all = Number((await status.textContent())!.match(/\d+/)![0]);
  await page.getByRole("checkbox", { name: "Has marginalia ✎" }).check();
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect(page).toHaveURL(/notes=1/);
  const filtered = Number((await status.textContent())!.match(/\d+/)![0]);
  expect(filtered).toBeGreaterThan(0);
  expect(filtered).toBeLessThan(all);
  await page.getByRole("link", { name: "Remove filter: Has marginalia ✎" }).click();
  await expect(status).toContainText(String(all));
});

test("book page flips the cover and switches the buy box", async ({ page }) => {
  await page.goto("/en/books/the-republic");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("The Republic");
  const back = page.getByRole("button", { name: "Back", exact: true });
  await back.click();
  await expect(back).toHaveAttribute("aria-pressed", "true");
  const buy = page.getByRole("complementary", { name: "Buy box" });
  await page.getByRole("button", { name: /\$31,200/ }).click();
  await expect(buy).toContainText("valen.lee");
  await expect(buy).toContainText("Winter Reading Fair applied");
  await expect(buy).toContainText("carries notes from 2 readers");
  await expect(page.getByRole("heading", { name: "Marginalia in valen.lee's copy" })).toBeVisible();
});

test("phone layout opens the hamburger menu @mobile", async ({ page }) => {
  await page.goto("/en/books/the-republic");
  await page.getByRole("button", { name: "Menu" }).click();
  const menu = page.getByRole("dialog");
  await expect(menu.getByRole("navigation", { name: "Main" })).toBeVisible();
  await menu.getByRole("link", { name: "With notes" }).click();
  await expect(page).toHaveURL(/notes=1/);
  await expect(page.getByRole("dialog")).toBeHidden();
});

test("a book opened from the notes listing selects the annotated copy", async ({ page }) => {
  await page.goto("/en/books?notes=1");
  await page.getByRole("link", { name: "The Republic", exact: true }).first().click();
  await expect(page.locator("button[aria-pressed=true]").filter({ hasText: "valen.lee" })).toHaveCount(1);
  await expect(page.locator("button[aria-pressed=true]").filter({ hasText: "Librería La Lengua" })).toHaveCount(0);
});

test("sample reviews and margin notes read in Spanish on /es, with the original a tap away", async ({ page }) => {
  await page.goto("/es/books/the-republic");
  await expect(page.getByRole("heading", { name: "Las notas lo hicieron mejor" })).toBeVisible();
  await expect(page.getByText("“Esta es la línea que me hizo llamar a mi hermana.”")).toBeVisible();
  const review = page.locator("li").filter({ has: page.getByRole("heading", { name: "Las notas lo hicieron mejor" }) });
  await review.getByText("Ver original").click();
  await expect(review.getByText("The notes made it better")).toBeVisible();
  await page.goto("/en/books/the-republic");
  await expect(page.getByRole("heading", { name: "My favorite of the year" })).toBeVisible();
});

test("search engines get a sitemap, robots rules and per-page language links", async ({ page, request }) => {
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Disallow: /en/checkout");
  expect(robots).toMatch(/Sitemap: .*\/sitemap\.xml/);
  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toContain("/es/books/the-great-gatsby</loc>");

  await page.goto("/es/books/the-great-gatsby");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/es\/books\/the-great-gatsby$/);
  await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute("href", /\/en\/books\/the-great-gatsby$/);
});

test("an unknown address shows the shop's own 404, in the reader's language", async ({ page }) => {
  const res = await page.goto("/es/no-existe");
  expect(res?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Esta página no está en nuestros estantes" })).toBeVisible();
  await expect(page).toHaveTitle(/Esta página no está/);
});
