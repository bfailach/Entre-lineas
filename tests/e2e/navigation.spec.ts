import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { config } from "dotenv";
import postgres from "postgres";

config({ path: ".env.local" });

const expectAccessible = async (page: Page) => {
  const r = await new AxeBuilder({ page } as unknown as ConstructorParameters<typeof AxeBuilder>[0]).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
};

test("a visitor picks a city and the arrival dates follow it", async ({ page }) => {
  await page.goto("/en/books/the-republic");
  await expect(page.getByRole("complementary", { name: "Buy" }).getByText("to Bogotá")).toBeVisible();
  const arrival = page.locator("aside b", { hasText: "Arrives" });
  const before = await arrival.textContent();
  const control = page.locator("header summary", { hasText: "Deliver to" });
  await control.click();
  await expect(page.getByRole("heading", { name: "Where should we deliver?" })).toBeVisible();
  await expect(page.locator("header details").getByRole("link", { name: "Sign in" })).toHaveAttribute("href", /next=.*the-republic/);
  await expectAccessible(page);
  await page.getByRole("combobox", { name: "Delivery city" }).selectOption("Leticia");
  await page.getByRole("button", { name: "Use", exact: true }).click();
  await expect(control).toContainText("Leticia");
  await expect(control).toBeFocused();
  await expect(page.getByRole("complementary", { name: "Buy" }).getByText("to Leticia")).toBeVisible();
  expect(await arrival.textContent()).not.toBe(before);

  await page.goto("/en/books");
  await expect(page.getByText("Arrives by (Leticia)").first()).toBeVisible();
  const [cookie] = (await page.context().cookies()).filter((c) => c.name === "el_place");
  expect(cookie).toMatchObject({ httpOnly: true, sameSite: "Lax" });
});

test("a reader chooses between saved addresses, and checkout starts with that one", async ({ page }) => {
  test.setTimeout(90_000);
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  await sql`DELETE FROM rate_limits`;
  const [listing] = await sql<{ id: string; slug: string }[]>`
    SELECT l.id, e.slug FROM listings l JOIN editions e ON e.id = l.edition_id JOIN sellers s ON s.id = l.seller_id
    WHERE s.slug = 'libreria-la-lengua' AND l.condition = 'new' AND l.status = 'active' AND l.stock >= 3 ORDER BY e.title LIMIT 1`;
  await sql.end();

  await page.goto("/en/sign-in?next=/account/addresses");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByLabel("Name on your reader card").fill("Irene");
  await page.getByLabel("Email").fill(`places-${Date.now()}@example.test`);
  await page.getByLabel("Password").fill("correct horse battery staple");
  await page.getByRole("checkbox", { name: /I accept/ }).check();
  await page.getByRole("button", { name: "Create account" }).last().click();
  await expect(page.getByRole("heading", { name: "Your addresses" })).toBeVisible();

  const add = async (label: string, street: string, dept: string, city: string, postal: string) => {
    await page.getByLabel("Street address").fill(street);
    await page.getByLabel("Department").selectOption(dept);
    await page.getByLabel("City", { exact: true }).selectOption(city);
    await page.getByLabel("Postal code").fill(postal);
    await page.getByLabel("Phone for the carrier").fill("+57 300 555 0101");
    await page.getByLabel("Label (optional)").fill(label);
    await page.getByRole("button", { name: "Save address" }).click();
    await expect(page.locator("main li", { hasText: street })).toBeVisible();
  };
  await add("Home", "Cra. 7 # 72-41", "Bogotá D.C.", "Bogotá", "110231");
  await add("My parents", "Cra. 43A # 6 Sur-15", "Antioquia", "Medellín", "050022");
  await expectAccessible(page);

  const control = page.locator("header summary", { hasText: "Deliver to" });
  await expect(control).toContainText("Medellín 050022"); // the one just added
  await control.click();
  await expectAccessible(page);
  await page.getByRole("button", { name: /^Home/ }).click();
  await expect(control).toContainText("Bogotá 110231");
  await control.click();
  await expect(page.getByRole("button", { name: /^Home/ })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: /^My parents/ }).click();
  await expect(control).toContainText("Medellín 050022");

  await page.goto(`/en/books/${listing!.slug}?copy=${listing!.id}`);
  await page.getByRole("button", { name: "Add to cart" }).first().click();
  await expect(page.getByText("View cart")).toBeVisible();
  await page.goto("/en/cart");
  await expect(page.getByText("At checkout", { exact: true })).toHaveCount(0);
  await page.goto("/en/checkout");
  await expect(page.getByRole("radio", { name: /My parents/ })).toBeChecked();
  await page.getByRole("radio", { name: /Cra\. 7/ }).check();
  await page.getByRole("button", { name: "Ship here" }).click();
  await expect(control).toContainText("Bogotá 110231");
  await expect(page.getByRole("radio", { name: /Cra\. 7/ })).toBeChecked();
});

test("help opens from the blue bar and closes with Escape or a link", async ({ page }) => {
  await page.goto("/es");
  const help = page.locator("nav summary", { hasText: "Ayuda" });
  await help.focus();
  await page.keyboard.press("Enter");
  const returns = page.getByRole("navigation", { name: "Categorías" }).getByRole("link", { name: /Devoluciones/ });
  await expect(returns).toBeVisible();
  await expectAccessible(page);
  await page.keyboard.press("Escape");
  await expect(returns).toBeHidden();
  await expect(help).toBeFocused();
  await help.click();
  await returns.click();
  await expect(page).toHaveURL(/\/es\/help#returns$/);
  await expect(returns).toBeHidden();
});

test("help and the delivery city work on a phone @mobile", async ({ page }) => {
  await page.goto("/en");
  await page.getByRole("button", { name: "Deliver to Bogotá" }).click();
  await expect(page.getByRole("dialog", { name: "Deliver to" })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("dialog").getByLabel("Delivery city").selectOption("Cali");
  await page.getByRole("button", { name: "Use", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Deliver to Cali" })).toBeVisible();
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await page.getByRole("dialog", { name: "Main" }).getByRole("link", { name: "Returns" }).click();
  await expect(page).toHaveURL(/\/en\/help#returns$/);
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
