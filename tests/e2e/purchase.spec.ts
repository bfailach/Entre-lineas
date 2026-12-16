import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { config } from "dotenv";
import postgres from "postgres";

config({ path: ".env.local" });

const axe = (page: Page) => new AxeBuilder({ page } as unknown as ConstructorParameters<typeof AxeBuilder>[0]);
async function expectAccessible(page: Page) {
  await page.waitForLoadState("networkidle");
  await expect(page).toHaveTitle(/\S/); // metadata can stream in after a client navigation
  const results = await axe(page).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}

const db = () => postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });

test.beforeEach(async () => {
  const sql = db();
  await sql`DELETE FROM rate_limits`;
  await sql.end();
});

/** A new book sold by the Bogotá shop, with stock to spare. */
async function pickListing() {
  const sql = db();
  const [row] = await sql<{ id: string; slug: string; title: string; stock: number; seller: string }[]>`
    SELECT l.id, e.slug, e.title, l.stock, s.slug AS seller FROM listings l
    JOIN editions e ON e.id = l.edition_id JOIN sellers s ON s.id = l.seller_id
    WHERE s.slug = 'libreria-la-lengua' AND l.condition = 'new' AND l.status = 'active' AND l.stock >= 3
    ORDER BY e.title LIMIT 1`;
  await sql.end();
  return row!;
}

async function stockOf(listingId: string) {
  const sql = db();
  const [r] = await sql<{ stock: number }[]>`SELECT stock FROM listings WHERE id = ${listingId}`;
  await sql.end();
  return r!.stock;
}

async function signUp(page: Page, email: string, name: string) {
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByLabel("Name on your reader card").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("correct horse battery staple");
  await page.getByRole("checkbox", { name: /I accept/ }).check();
  await page.getByRole("button", { name: "Create account" }).last().click();
}

async function addAddress(page: Page) {
  await page.getByLabel("Street address").fill("Calle 85 # 11-53, Apto 402");
  await page.getByLabel("Department").selectOption("Bogotá D.C.");
  await page.getByLabel("City", { exact: true }).selectOption("Bogotá");
  await page.getByLabel("Postal code").fill("110221");
  await page.getByLabel("Phone for the carrier").fill("+57 300 555 0101");
  await page.getByRole("button", { name: "Save address" }).click();
}

/** Picks the shop's new copy in the chooser. */
async function chooseOffer(page: Page, listingId: string) {
  await page.locator("button[aria-pressed]").filter({ hasText: "Librería La Lengua" }).filter({ hasText: /^New/ }).first().click();
  await expect(page.locator(`input[name="listingId"][value="${listingId}"]`)).toHaveCount(1);
}

test("guest cart, sign up at checkout, pay, seller ships, buyer tracks", async ({ page }) => {
  const listing = await pickListing();
  const before = await stockOf(listing.id);
  const email = `buyer-${Date.now()}@example.test`;

  // Guest adds a book.
  await page.goto(`/en/books/${listing.slug}`);
  await chooseOffer(page, listing.id);
  await page.getByRole("button", { name: "Add to cart" }).click();
  await expect(page.getByText("Added to your cart.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Cart · 1 item" })).toBeVisible();

  await page.goto("/en/cart");
  await expect(page.getByRole("link", { name: listing.title })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("link", { name: "Proceed to checkout" }).click();

  // Sign-up returns to checkout, and the guest cart follows the new account.
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fcheckout|\/sign-in\?next=\/checkout/);
  await signUp(page, email, "Ana Lectora");
  await expect(page).toHaveURL(/\/en\/checkout/);
  await expect(page.getByLabel("Recipient")).toHaveValue("Ana Lectora");
  await expectAccessible(page);
  await addAddress(page);

  await expect(page.getByText(/Arrives/).first()).toBeVisible();
  await expect(page.getByText(`${listing.title} × 1`)).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("button", { name: /Place order/ }).click();

  // Practice payment page.
  await expect(page.getByRole("heading", { name: "Practice payment" })).toBeVisible();
  expect(await stockOf(listing.id)).toBe(before - 1); // held while paying
  await page.getByRole("button", { name: "Approve payment" }).click();
  await expect(page.getByRole("heading", { name: "Thank you. It's on its way." })).toBeVisible();
  await expect(page.getByRole("link", { name: "Cart · 0 items" })).toBeVisible();
  await expectAccessible(page);
  const orderNumber = (await page.getByRole("status").textContent())!.match(/EL-\d{6}-[A-Z0-9]{6}/)![0];

  // Money and mail.
  const sql = db();
  const [order] = await sql`SELECT id, status, total_minor::float8 AS total FROM orders WHERE number = ${orderNumber}`;
  expect(order!.status).toBe("paid");
  const ledger = await sql`SELECT direction, amount_minor::float8 AS amount FROM ledger_entries WHERE order_id = ${order!.id}`;
  const debit = ledger.filter((l) => l.direction === "debit").reduce((a, l) => a + l.amount, 0);
  const credit = ledger.filter((l) => l.direction === "credit").reduce((a, l) => a + l.amount, 0);
  expect(debit).toBe(order!.total);
  expect(credit).toBe(order!.total);
  const [payout] = await sql`SELECT p.status FROM payouts p JOIN order_packages op ON op.id = p.package_id WHERE op.order_id = ${order!.id}`;
  expect(payout!.status).toBe("held");
  await expect.poll(async () => (await sql`SELECT status FROM email_outbox WHERE to_email = ${email} AND template = 'order_confirmation'`)[0]?.status).toBe("sent");

  // Buyer sees the order.
  await page.getByRole("link", { name: "View order" }).click();
  await expect(page.getByRole("heading", { name: `Order ${orderNumber}` })).toBeVisible();
  await expect(page.getByText("Preparing").first()).toBeVisible();
  await expectAccessible(page);

  // The same account helps run the shop, and ships the package.
  await sql`INSERT INTO seller_members (seller_id, user_id, role)
    SELECT s.id, u.id, 'owner' FROM sellers s, users u WHERE s.slug = ${listing.seller} AND u.email = ${email}`;
  await page.goto("/en/sell");
  await expectAccessible(page);
  const card = page.getByRole("listitem").filter({ hasText: orderNumber });
  await card.getByLabel("Carrier").selectOption("Servientrega");
  await card.getByLabel("Tracking number").fill("SV-2026121501");
  await card.getByRole("button", { name: "Mark as shipped" }).click();
  await expect(page.getByText(/Marked as shipped/)).toBeVisible();
  const [shipped] = await sql`SELECT p.status FROM payouts p JOIN order_packages op ON op.id = p.package_id WHERE op.order_id = ${order!.id}`;
  expect(shipped!.status).toBe("scheduled");

  await page.goto(`/en/account/orders/${orderNumber}`);
  await expect(page.getByText("Servientrega tracking SV-2026121501")).toBeVisible();

  await page.goto("/en/sell/listings");
  await expectAccessible(page);
  await page.goto("/en/sell/payouts");
  await expect(page.getByRole("rowheader", { name: orderNumber })).toBeVisible();
  await expectAccessible(page);
  await sql.end();
});

test("a declined payment cancels the order and puts the book back", async ({ page }) => {
  const listing = await pickListing();
  await page.goto("/en/sign-in");
  await signUp(page, `declined-${Date.now()}@example.test`, "Declined Reader");
  await expect(page.getByRole("heading", { name: "Hello, Declined Reader" })).toBeVisible();

  await page.goto(`/en/books/${listing.slug}`);
  const before = await stockOf(listing.id);
  await chooseOffer(page, listing.id);
  await page.getByRole("button", { name: "Buy now" }).click();
  await expect(page).toHaveURL(/\/en\/checkout/);
  await addAddress(page);
  await page.getByRole("button", { name: /Place order/ }).click();
  await page.getByRole("button", { name: "Decline payment" }).click();
  await expect(page.getByRole("heading", { name: "The payment didn't go through" })).toBeVisible();
  expect(await stockOf(listing.id)).toBe(before);
});

test("unpaid orders expire and restock when the hold runs out", async ({ page, request }) => {
  const listing = await pickListing();
  await page.goto("/en/sign-in");
  const email = `expired-${Date.now()}@example.test`;
  await signUp(page, email, "Slow Payer");
  await expect(page.getByRole("heading", { name: "Hello, Slow Payer" })).toBeVisible();
  await page.goto(`/en/books/${listing.slug}`);
  const before = await stockOf(listing.id);
  await chooseOffer(page, listing.id);
  await page.getByRole("button", { name: "Buy now" }).click();
  await addAddress(page);
  await page.getByRole("button", { name: /Place order/ }).click();
  await expect(page.getByRole("heading", { name: "Practice payment" })).toBeVisible();
  expect(await stockOf(listing.id)).toBe(before - 1);

  const sql = db();
  await sql`UPDATE orders SET expires_at = now() - interval '1 minute'
    WHERE user_id = (SELECT id FROM users WHERE email = ${email}) AND status = 'pending_payment'`;
  expect((await request.get("/api/cron")).status()).toBe(401);
  const res = await request.get("/api/cron", { headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` } });
  expect(res.ok()).toBe(true);
  expect((await res.json()).expired).toBeGreaterThanOrEqual(1);
  expect(await stockOf(listing.id)).toBe(before);
  const [o] = await sql`SELECT status FROM orders WHERE user_id = (SELECT id FROM users WHERE email = ${email})`;
  expect(o!.status).toBe("cancelled");
  await sql.end();
});

test("webhooks refuse unsigned notifications", async ({ request }) => {
  // Not configured locally: the endpoints don't exist until their secrets are set.
  const wompi = await request.post("/api/webhooks/wompi", { data: { event: "transaction.updated" } });
  expect([401, 404]).toContain(wompi.status());
  const mp = await request.post("/api/webhooks/mercadopago?type=payment&data.id=1", { data: {} });
  expect([401, 404]).toContain(mp.status());
});
