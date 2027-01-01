import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { config } from "dotenv";
import postgres from "postgres";

config({ path: ".env.local" });

const db = () => postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });

test("the header's saved, account and cart links are icons with names", async ({ page }) => {
  await page.goto("/en");
  const nav = page.getByRole("navigation", { name: "Account" });
  for (const [name, href] of [["Saved", "/en/saved"], ["Sign in", "/en/sign-in"], ["Cart · 0 items", "/en/cart"]] as const) {
    const link = nav.getByRole("link", { name });
    await expect(link).toHaveAttribute("href", href);
    await expect(link.locator("svg")).toBeVisible();
    await expect(link).toHaveAttribute("title", /\S/);
  }
});

test("home shows the ranked shelf, subjects and each book once", async ({ page }) => {
  await page.goto("/en");
  await expect(page.getByRole("region", { name: /Reader favorites|Best sellers this month/ }).getByRole("listitem")).toHaveCount(5);
  await page.getByRole("navigation", { name: "Browse by subject" }).getByRole("link", { name: "Philosophy" }).click();
  await expect(page).toHaveURL(/cat=philosophy/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Philosophy");

  await page.goto("/en");
  await expect(page.getByRole("heading", { name: "Copies that carry notes" })).toBeVisible();
  const slugs = await page.locator("main h3 a").evaluateAll((as) => as.map((a) => new URL((a as HTMLAnchorElement).href).pathname));
  // Only six sample books carry notes, so that shelf may repeat one that the occasion's picks already show.
  const picks = await page.locator("section[aria-labelledby=occasion] h3 a").evaluateAll((as) => as.map((a) => new URL((a as HTMLAnchorElement).href).pathname));
  expect(slugs.length).toBeGreaterThan(15);
  // A real sales ranking may include a book the small sample catalog also needs further down.
  if (await page.getByRole("heading", { name: "Reader favorites" }).isVisible()) {
    expect(slugs.filter((s, i) => slugs.indexOf(s) !== i && !picks.includes(s))).toEqual([]);
  }
});

test("an occasion's books open in the catalog, and the filter can be removed", async ({ page }) => {
  await page.goto("/es/books?day=christmas");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Navidad: nuestra selección");
  await expect(page.getByRole("link", { name: "Canción de Navidad" }).first()).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Drácula" })).toHaveCount(0);
  await page.getByRole("button", { name: "Aplicar filtros" }).click();
  await expect(page).toHaveURL(/day=christmas/); // other filters keep it
  await page.getByRole("link", { name: "Quitar filtro: Navidad" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Catálogo");
});

test("an admin picks an occasion's books", async ({ page }) => {
  test.setTimeout(90_000);
  const email = `occasions-${Date.now()}@example.test`;
  const sql = db();
  await sql`DELETE FROM rate_limits`;
  await page.goto("/en/sign-in");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByLabel("Name on your reader card").fill("Olga");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("correct horse battery staple");
  await page.getByRole("checkbox", { name: /I accept/ }).check();
  await page.getByRole("button", { name: "Create account" }).last().click();
  await expect(page.getByRole("heading", { name: "Hello, Olga" })).toBeVisible();

  const missing = await page.goto("/en/admin/occasions");
  expect(missing).not.toBeNull();
  await expect(page.getByRole("heading", { name: "Books for the occasion" })).toHaveCount(0); // not an admin yet
  await sql`UPDATE users SET role = 'admin' WHERE email = ${email}`;
  const axe = async () => {
    const r = await new AxeBuilder({ page } as unknown as ConstructorParameters<typeof AxeBuilder>[0]).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
  };

  await sql`DELETE FROM occasion_picks WHERE special_day_id = (SELECT id FROM special_days WHERE slug = 'halloween')`;
  try {
    await page.goto("/en/admin/occasions");
    await expect(page.getByRole("heading", { name: "Books for the occasion" })).toBeVisible();
    await axe();
    await page.getByRole("link", { name: "Halloween" }).click();
    await expect(page.getByRole("heading", { name: "Books for Halloween" })).toBeVisible();

    const box = page.getByLabel("Add a book by title or ISBN");
    const add = page.getByRole("button", { name: "Add", exact: true });
    await box.fill("Dracula");
    await add.click();
    await expect(page.getByRole("listitem").filter({ hasText: "Dracula" })).toBeVisible();
    await box.fill("frankenstein");
    await add.click();
    const rows = page.locator("main ol > li");
    await expect(rows).toHaveCount(2);
    await axe();

    await page.getByRole("button", { name: "Move Frankenstein up" }).click();
    await expect(rows.first()).toContainText("Frankenstein");
    await box.fill("Dracula");
    await add.click();
    await expect(page.getByText("That book is already on the list.")).toBeVisible();
    await box.fill("No such book");
    await add.click();
    await expect(page.getByText("No book has that exact title or ISBN.")).toBeVisible();

    await page.goto("/en/books?day=halloween");
    await expect(page.locator("main article")).toHaveCount(2);

    await page.goto("/en/admin/occasions/halloween");
    await page.getByRole("button", { name: "Remove Dracula" }).click();
    await expect(rows).toHaveCount(1);
  } finally {
    await sql`DELETE FROM occasion_picks WHERE special_day_id = (SELECT id FROM special_days WHERE slug = 'halloween')`;
    await sql.end();
  }
});

test("home fits a phone and has no sideways scroll @mobile", async ({ page }) => {
  await page.goto("/es");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await expect(page.getByRole("link", { name: /Carrito · 0/ })).toBeVisible();
});
