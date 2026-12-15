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
  await page.getByRole("combobox", { name: "Search", exact: true }).fill("ines marul");
  await page.getByRole("combobox", { name: "Search", exact: true }).press("Enter");
  await expect(page).toHaveURL(/q=ines\+marul/);
  await expect(page.getByRole("link", { name: /La casa de arena/ }).first()).toBeVisible();
  await page.goto("/en/books?q=978-958-10-0000-5&view=covers");
  await expect(page.getByRole("heading", { level: 2, name: "La casa de arena" })).toBeVisible();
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
  await page.goto("/en/books/la-casa-de-arena");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("La casa de arena");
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

test("phone layout shows the bottom tab bar @mobile", async ({ page }) => {
  await page.goto("/en/books/la-casa-de-arena");
  await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
});
