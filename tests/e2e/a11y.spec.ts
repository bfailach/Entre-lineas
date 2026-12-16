import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// @axe-core/playwright is typed against a newer Playwright; the runtime API is the same.
const axe = (page: Page) => new AxeBuilder({ page } as unknown as ConstructorParameters<typeof AxeBuilder>[0]);

const pages = [
  ["home", "/en"],
  ["home es", "/es"],
  ["catalog", "/en/books"],
  ["catalog, used, in Spanish", "/es/books?type=used"],
  ["catalog empty", "/en/books?q=zzzzzzzz"],
  ["book", "/en/books/the-republic"],
  ["author", "/en/authors/plato"],
  ["publisher", "/es/publishers/ed-mare"],
  ["sign in", "/en/sign-in"],
  ["help", "/en/help"],
  ["help es", "/es/help"],
  ["catalog with a correction", "/en/books?q=wutherng+heights"],
  ["cart empty", "/es/cart"],
  ["forgot password", "/es/sign-in/forgot"],
  ["reset password, expired link", "/en/sign-in/reset?error=INVALID_TOKEN"],
  ["not found", "/es/no-existe"],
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
  await page.goto("/en/books/the-republic");
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page.getByRole("region", { name: /Back cover of The Republic/ })).toContainText("Socrates and his friends");
  const results = await axe(page).include("main").withTags(["wcag2aa"]).analyze();
  expect(results.violations).toEqual([]);
});
