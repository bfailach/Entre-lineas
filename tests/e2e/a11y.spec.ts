import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// @axe-core/playwright is typed against a newer Playwright; the runtime API is the same.
const axe = (page: Page) => new AxeBuilder({ page } as unknown as ConstructorParameters<typeof AxeBuilder>[0]);

const pages = [
  ["home", "/en"],
  ["home es", "/es"],
  ["catalog stack", "/en/books"],
  ["catalog covers", "/es/books?view=covers&type=used"],
  ["catalog empty", "/en/books?q=zzzzzzzz"],
  ["book", "/en/books/la-casa-de-arena"],
  ["author", "/en/authors/ines-marulanda"],
  ["publisher", "/es/publishers/ed-mare"],
  ["sign in", "/en/sign-in"],
  ["help", "/en/help"],
  ["help es", "/es/help"],
  ["catalog with a correction", "/en/books?q=cartografo+siego"],
  ["cart empty", "/es/cart"],
];

for (const [name, url] of pages) {
  test(`${name} has no WCAG 2.2 AA violations`, async ({ page }) => {
    await page.goto(url);
    await page.waitForLoadState("networkidle");
    const results = await axe(page).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
  });
}

test("book back cover passes contrast and is readable when flipped", async ({ page }) => {
  await page.goto("/en/books/la-casa-de-arena");
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page.getByRole("region", { name: /Back cover of La casa de arena/ })).toContainText("Una familia construye");
  const results = await axe(page).include("main").withTags(["wcag2aa"]).analyze();
  expect(results.violations).toEqual([]);
});
