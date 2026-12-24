import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { config } from "dotenv";
import postgres from "postgres";

config({ path: ".env.local" });

const axe = (page: Page) => new AxeBuilder({ page } as unknown as ConstructorParameters<typeof AxeBuilder>[0]);
async function expectAccessible(page: Page) {
  await page.waitForLoadState("load");
  await expect(page).toHaveTitle(/\S/);
  const results = await axe(page).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}

const db = () => postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });

test.beforeEach(async () => {
  const sql = db();
  await sql`DELETE FROM rate_limits`;
  await sql.end();
});

test.describe("search", () => {
  test("suggests books and authors as you type, despite a typo, and opens one with the keyboard", async ({ page }) => {
    await page.goto("/en");
    const box = page.getByRole("combobox", { name: "Search", exact: true });
    await box.fill("shakespere");
    const list = page.getByRole("listbox", { name: "Suggestions" });
    await expect(list.getByRole("option", { name: /Hamlet/ })).toBeVisible();
    await expect(list.getByRole("group", { name: "Authors" }).getByRole("option", { name: "William Shakespeare" })).toBeVisible();
    await expect(box).toHaveAttribute("aria-expanded", "true");
    await expectAccessible(page);

    await box.press("ArrowDown");
    await expect(box).toHaveAttribute("aria-activedescendant", /.+/);
    await box.press("Escape");
    await expect(box).toHaveAttribute("aria-expanded", "false");

    await box.press("ArrowDown");
    const first = await list.getByRole("option").first().textContent();
    await box.press("Enter");
    await expect(page).toHaveURL(/\/en\/books\/[a-z0-9-]+$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(first!.split(",")[0]!.trim());
  });

  test("Enter with nothing chosen still searches the catalog, which forgives typos and offers a correction", async ({ page }) => {
    await page.goto("/en");
    const box = page.getByRole("combobox", { name: "Search", exact: true });
    await box.fill("wutherng heights");
    await box.press("Enter");
    await expect(page).toHaveURL(/q=wutherng\+heights/);
    await expect(page.getByRole("link", { name: "Wuthering Heights" }).first()).toBeVisible();
    await page.getByRole("link", { name: "wuthering heights", exact: true }).click();
    await expect(page).toHaveURL(/q=wuthering\+heights/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("wuthering heights");
  });
});

test.describe("reader assistant", () => {
  test("answers policy questions and finds books without an AI key", async ({ page }) => {
    await page.goto("/en/help");
    await expect(page.getByRole("heading", { name: "Reader assistant" })).toBeVisible();
    const log = page.getByRole("log", { name: "Conversation with the assistant" });

    // The buttons do nothing until the page's script has loaded, so try again if the first click was too early.
    await expect(async () => {
      await page.getByRole("button", { name: "How much is shipping?" }).click();
      await expect(log).toContainText("ships free", { timeout: 2000 });
    }).toPass();
    await expect(log.getByRole("link", { name: "More on Shipping and arrival times" })).toBeVisible();

    await page.getByLabel("Your message").fill("Do you have The Odyssey?");
    await page.getByRole("button", { name: "Send" }).click();
    await expect(log.getByRole("link", { name: "The Odyssey" })).toBeVisible();

    await page.getByLabel("Your message").fill("Where is my order?");
    await page.getByRole("button", { name: "Send" }).click();
    await expect(log).toContainText("Sign in and I'll look up your orders");
    await expectAccessible(page);
  });

  test("Spanish help page, in Spanish", async ({ page }) => {
    await page.goto("/es/help");
    await expect(async () => {
      await page.getByRole("button", { name: "¿Cómo funcionan las devoluciones?" }).click();
      await expect(page.getByRole("log")).toContainText("5 días hábiles", { timeout: 2000 });
    }).toPass();
    await expect(page.getByRole("heading", { name: "Devoluciones" })).toBeVisible();
  });

  test("tells a signed-in reader where their order is, and hands off to a person", async ({ page }) => {
    const email = `helpee-${Date.now()}@example.test`;
    await page.goto("/en/sign-in");
    await page.getByRole("button", { name: "Create account" }).click();
    await page.getByLabel("Name on your reader card").fill("Helpee Reader");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("correct horse battery staple");
    await page.getByRole("checkbox", { name: /I accept/ }).check();
    await page.getByRole("button", { name: "Create account" }).last().click();
    await expect(page.getByRole("heading", { name: "Hello, Helpee Reader" })).toBeVisible();

    const number = `EL-261215-T${String(Date.now()).slice(-5)}`;
    const sql = db();
    await sql.begin(async (tx) => {
      const [l] = await tx<{ id: string; seller_id: string; price: number }[]>`
        SELECT l.id, l.seller_id, l.price_minor::float8 AS price FROM listings l JOIN editions e ON e.id = l.edition_id
        WHERE e.slug = 'the-odyssey' AND l.status = 'active' LIMIT 1`;
      const [o] = await tx<{ id: string }[]>`
        INSERT INTO orders (number, user_id, subtotal_minor, shipping_minor, total_minor, status, placed_at)
        SELECT ${number}, u.id, ${l!.price}, 0, ${l!.price}, 'shipped', now() FROM users u WHERE u.email = ${email} RETURNING id`;
      const [p] = await tx<{ id: string }[]>`
        INSERT INTO order_packages (order_id, seller_id, status, eta_from, eta_to, carrier, tracking_number, shipped_at)
        VALUES (${o!.id}, ${l!.seller_id}, 'in_transit', '2026-12-17', '2026-12-18', 'Servientrega', 'SV123456', now()) RETURNING id`;
      await tx`INSERT INTO order_items (package_id, listing_id, unit_price_minor) VALUES (${p!.id}, ${l!.id}, ${l!.price})`;
    });

    await page.goto(`/en/account/orders/${number}`);
    await page.getByRole("link", { name: "Need help with this order?" }).click();
    await expect(page.getByLabel("Your message")).toHaveValue(`Where is my order ${number}?`);
    await page.getByRole("button", { name: "Send" }).click();
    const log = page.getByRole("log");
    await expect(log).toContainText(`Order ${number} is on its way.`);
    await expect(log).toContainText("Servientrega tracking SV123456");

    await page.getByLabel("Your message").fill("I'd like to talk to a person please");
    await page.getByRole("button", { name: "Send" }).click();
    await expect(log).toContainText("I've passed this conversation to our team");
    await expectAccessible(page);

    const [conv] = await sql<{ handed_off: boolean; turns: number }[]>`
      SELECT b.handed_off, jsonb_array_length(b.messages) AS turns FROM bot_conversations b JOIN users u ON u.id = b.user_id
      WHERE u.email = ${email} ORDER BY b.updated_at DESC LIMIT 1`;
    expect(conv).toEqual({ handed_off: true, turns: 4 });
    await sql.end();
  });
});
