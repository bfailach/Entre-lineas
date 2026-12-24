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
const PASSWORD = "correct horse battery staple";

test.beforeEach(async () => {
  const sql = db();
  await sql`DELETE FROM rate_limits`;
  await sql.end();
});

async function signUp(page: Page, email: string, name: string) {
  await page.goto("/en/sign-in");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByLabel("Name on your reader card").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("checkbox", { name: /I accept/ }).check();
  await page.getByRole("button", { name: "Create account" }).last().click();
  await expect(page.getByRole("heading", { name: `Hello, ${name}` })).toBeVisible();
}

/** A fresh account with the admin role. */
async function signUpAdmin(page: Page, name = "Ada Admin") {
  const email = `admin-${Date.now()}@example.test`;
  await signUp(page, email, name);
  const sql = db();
  await sql`UPDATE users SET role = 'admin' WHERE email = ${email}`;
  await sql.end();
  return email;
}

/** Today's date in Bogotá, plus some days. */
const bogotaDay = (plus = 0) => new Date(Date.now() - 5 * 3_600_000 + plus * 86_400_000).toISOString().slice(0, 10);

test("only admins get in", async ({ page }) => {
  await page.goto("/en/admin");
  await expect(page).toHaveURL(/\/en\/sign-in\?next=/);

  const email = `notadmin-${Date.now()}@example.test`;
  await signUp(page, email, "Norma Reader");
  await page.goto("/en/admin/payouts");
  await expect(page.getByRole("heading", { name: "This page is not on our shelves" })).toBeVisible();
  await page.goto("/en/account");
  await expect(page.getByRole("link", { name: "Admin panel" })).toHaveCount(0);

  const sql = db();
  await sql`UPDATE users SET role = 'admin' WHERE email = ${email}`;
  await sql.end();
  await page.goto("/en/account");
  await page.getByRole("link", { name: "Admin panel" }).click();
  await expect(page.getByRole("heading", { name: "Hello, Norma" })).toBeVisible();
  await expect(page.getByRole("link", { name: /waiting for verification/ })).toBeVisible();
  await expectAccessible(page);
});

test("plan a promotion from the calendar, see the price change, pause it", async ({ page }) => {
  test.setTimeout(90_000);
  await signUpAdmin(page);
  await page.goto("/en/admin/promotions");
  await expectAccessible(page);
  await page.getByRole("link", { name: "Plan a promotion for Christmas" }).click();
  await expect(page.getByRole("heading", { name: "New promotion for Christmas" })).toBeVisible();
  await expect(page.getByLabel("Name in Spanish")).toHaveValue("Navidad");
  await expectAccessible(page);

  const name = `Christmas test ${Date.now()}`;
  await page.getByLabel("Name in English").fill(name);
  await page.getByLabel("Banner in English").fill("Christmas · 30% off The Republic");
  await expect(page.getByText("Christmas · 30% off The Republic", { exact: true }).last()).toBeVisible(); // preview
  await page.getByLabel("First day").fill(bogotaDay(0));
  await page.getByLabel("Last day").fill(bogotaDay(2));
  await page.getByLabel("Percent (1–90)").fill("30");
  await page.getByLabel("Applies to").selectOption("edition");
  await page.getByLabel("Book", { exact: true }).fill("9789581000005");
  await page.getByRole("button", { name: "Create promotion" }).click();

  await expect(page.getByText(`Saved “${name}”.`)).toBeVisible();
  const row = page.getByRole("row").filter({ hasText: name });
  await expect(row.getByText("Live")).toBeVisible();
  await expect(row.getByText("Gives a stamp")).toBeVisible();
  await expect(page.getByRole("link", { name: "Plan a promotion for Christmas" })).toHaveCount(0); // now planned

  const sql = db();
  const [p] = await sql`SELECT p.discount_value::int AS v, p.scope, st.code FROM promotions p LEFT JOIN stamps st ON st.id = p.stamp_id WHERE p.name_en = ${name}`;
  expect(p).toMatchObject({ v: 30, scope: "edition" });
  expect(p!.code).toMatch(/^CHRISTMAS-TEST-/);

  // 30% off the new copy at 58,000.
  await page.goto("/en/books/the-republic");
  await expect(page.locator("button[aria-pressed]").filter({ hasText: "Librería La Lengua" }).first()).toContainText("$40,600");

  // Pause it: the price goes back.
  await page.goto("/en/admin/promotions");
  await page.getByRole("button", { name: `Pause ${name}` }).click();
  await expect(page.getByRole("row").filter({ hasText: name }).getByText("Paused")).toBeVisible();
  await page.goto("/en/books/the-republic");
  await expect(page.locator("button[aria-pressed]").filter({ hasText: "Librería La Lengua" }).first()).toContainText("$58,000");
  await sql`UPDATE promotions SET ends_at = now() WHERE name_en = ${name}`; // out of the way of later tests
  await sql.end();
});

test("the builder explains what's wrong", async ({ page }) => {
  await signUpAdmin(page);
  await page.goto("/en/admin/promotions/new");
  await page.getByLabel("Name in English").fill("Broken");
  await page.getByLabel("Name in Spanish").fill("Rota");
  await page.getByLabel("First day").fill(bogotaDay(5));
  await page.getByLabel("Last day").fill(bogotaDay(1));
  await page.getByLabel("Applies to").selectOption("edition");
  await page.getByLabel("Book", { exact: true }).fill("not-a-book");
  await page.getByRole("button", { name: "Create promotion" }).click();
  await expect(page.getByText("The last day must be on or after the first.")).toBeVisible();
  await page.getByLabel("Last day").fill(bogotaDay(6));
  await page.getByRole("button", { name: "Create promotion" }).click();
  await expect(page.getByText("We couldn't find that. Check the ISBN or address.")).toBeVisible();
  await expect(page.getByLabel("Name in English")).toHaveValue("Broken"); // what was typed survives the error
  await expectAccessible(page);
});

test("moderate a held review and a held margin note", async ({ page }) => {
  await signUpAdmin(page, "Mo Moderator");
  // A review with a link waits for a moderator.
  await page.goto("/en/books/la-republica");
  await page.locator("label").filter({ hasText: "5 stars" }).click();
  await page.getByLabel("Your review (optional)").fill("Find my notes at https://example.com/salt");
  await page.getByRole("button", { name: "Publish review" }).click();
  await expect(page.getByText(/wait for a moderator/)).toBeVisible();

  const sql = db();
  const [note] = await sql`
    INSERT INTO margin_notes (copy_id, reader_seq, page, body, moderation_status)
    SELECT c.id, 9, 3, 'Write me: reader@example.com', 'pending' FROM copies c ORDER BY c.created_at LIMIT 1 RETURNING id`;
  await sql`INSERT INTO moderation_cases (subject_type, subject_id, reason) VALUES ('margin_note', ${note!.id}, 'contains_link_or_contact')`;

  await page.goto("/en/admin/moderation");
  await expect(page.getByText("Find my notes at https://example.com/salt")).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("button", { name: "Publish this review of La República" }).click();
  await expect(page.getByText("Find my notes at https://example.com/salt")).toHaveCount(0);
  const [r] = await sql`SELECT r.status FROM reviews r JOIN users u ON u.id = r.user_id WHERE u.name = 'Mo Moderator' ORDER BY r.created_at DESC LIMIT 1`;
  expect(r!.status).toBe("published");

  const item = page.getByRole("listitem").filter({ hasText: "Write me: reader@example.com" });
  await item.getByLabel("Note for the record (optional)").fill("contact details");
  await item.getByRole("button", { name: /^Hide this margin note/ }).click();
  await expect(page.getByText("Write me: reader@example.com")).toHaveCount(0);
  const [n] = await sql`SELECT moderation_status FROM margin_notes WHERE id = ${note!.id}`;
  expect(n!.moderation_status).toBe("rejected");
  const [c] = await sql`SELECT status, resolution FROM moderation_cases WHERE subject_id = ${note!.id}`;
  expect(c).toMatchObject({ status: "resolved", resolution: "hide: contact details" });

  // The published review is on the book page.
  await page.goto("/en/books/la-republica");
  await expect(page.locator("p", { hasText: /^Find my notes at https:\/\/example.com\/salt$/ }).first()).toBeVisible();
  await sql.end();
});

test("record a due payout: ledger, email and history", async ({ page }) => {
  test.setTimeout(90_000);
  const sql = db();
  // A shipped package whose hold has passed, for a shop with an owner who gets the email.
  const ownerEmail = `owner-${Date.now()}@example.test`;
  const [owner] = await sql`INSERT INTO users (id, name, email, email_verified) VALUES (${`u-${Date.now()}`}, 'Olga Owner', ${ownerEmail}, true) RETURNING id`;
  const [shop] = await sql`SELECT id FROM sellers WHERE slug = 'casa-tinta'`;
  await sql`INSERT INTO seller_members (seller_id, user_id, role) VALUES (${shop!.id}, ${owner!.id}, 'owner')`;
  const number = `EL-TEST-${Date.now().toString(36).toUpperCase()}`;
  const [order] = await sql`
    INSERT INTO orders (number, user_id, status, subtotal_minor, shipping_minor, total_minor, currency)
    VALUES (${number}, ${owner!.id}, 'shipped', 4000000, 0, 4000000, 'COP') RETURNING id`;
  const [pkg] = await sql`INSERT INTO order_packages (order_id, seller_id, status) VALUES (${order!.id}, ${shop!.id}, 'shipped') RETURNING id`;
  await sql`INSERT INTO payouts (seller_id, package_id, gross_minor, commission_minor, net_minor, currency, status, release_after)
    VALUES (${shop!.id}, ${pkg!.id}, 4000000, 480000, 3520000, 'COP', 'scheduled', now() - interval '1 day')`;
  // Its sale, as settlement would have booked it.
  const txn = crypto.randomUUID();
  await sql`INSERT INTO ledger_entries (txn_id, account, direction, amount_minor, currency, order_id) VALUES
    (${txn}, 'platform:psp_clearing', 'debit', 4000000, 'COP', ${order!.id}),
    (${txn}, ${`seller:${shop!.id}:payable`}, 'credit', 3520000, 'COP', ${order!.id}),
    (${txn}, 'platform:commission', 'credit', 480000, 'COP', ${order!.id})`;
  const balance = async () =>
    Number((await sql`SELECT COALESCE(sum(CASE direction WHEN 'credit' THEN amount_minor ELSE -amount_minor END), 0)::float8 AS b FROM ledger_entries WHERE account = ${`seller:${shop!.id}:payable`}`)[0]!.b);
  const before = await balance();

  await signUpAdmin(page, "Pat Payer");
  await page.goto("/en/admin/payouts");
  const section = page.getByRole("region", { name: "Casa Tinta" });
  await expect(section.getByRole("rowheader", { name: number })).toBeVisible();
  await expectAccessible(page);
  // Pay only this test's payout.
  for (const box of await section.getByRole("checkbox").all()) {
    if ((await box.getAttribute("aria-label")) !== `Include order ${number}`) await box.uncheck();
  }
  await section.getByLabel("Bank transfer reference").fill("TRF-2026-0042");
  await section.getByRole("button", { name: "Record as paid: payouts to Casa Tinta" }).click();
  await expect(page.getByText(/Recorded 1 payout to 1 seller: \$35,200/)).toBeVisible();

  expect(await balance()).toBe(before - 3_520_000);
  const [paid] = await sql`SELECT status, provider_ref FROM payouts WHERE package_id = ${pkg!.id}`;
  expect(paid).toMatchObject({ status: "paid", provider_ref: "TRF-2026-0042" });
  await expect.poll(async () => (await sql`SELECT 1 FROM email_outbox WHERE to_email = ${ownerEmail} AND template = 'seller_payout'`).length).toBe(1);

  await page.getByRole("link", { name: "Paid" }).click();
  await expect(page.getByRole("row").filter({ hasText: number }).getByText("TRF-2026-0042")).toBeVisible();
  await expectAccessible(page);
  await sql.end();
});

test("money that arrives after an order was cancelled: refund it and close the case", async ({ page }) => {
  const sql = db();
  const number = `EL-LATE-${Date.now().toString(36).toUpperCase()}`;
  const [buyer] = await sql`INSERT INTO users (id, name, email) VALUES (${`l-${Date.now()}`}, 'Lola Late', ${`late-${Date.now()}@example.test`}) RETURNING id`;
  const [order] = await sql`INSERT INTO orders (number, user_id, status, subtotal_minor, shipping_minor, total_minor, currency)
    VALUES (${number}, ${buyer!.id}, 'cancelled', 4000000, 0, 4000000, 'COP') RETURNING id`;
  const [pay] = await sql`INSERT INTO payments (order_id, provider, provider_ref, method, amount_minor, currency, status)
    VALUES (${order!.id}, 'test', ${`tx-${number}`}, 'card', 4000000, 'COP', 'captured') RETURNING id`;
  await sql`INSERT INTO refunds (payment_id, amount_minor, reason) VALUES (${pay!.id}, 4000000, 'paid_after_cancellation')`;
  const txn = crypto.randomUUID();
  await sql`INSERT INTO ledger_entries (txn_id, account, direction, amount_minor, currency, order_id) VALUES
    (${txn}, 'platform:psp_clearing', 'debit', 4000000, 'COP', ${order!.id}), (${txn}, 'platform:refunds_payable', 'credit', 4000000, 'COP', ${order!.id})`;

  await signUpAdmin(page, "Rita Refunds");
  await page.goto("/en/admin/payouts");
  const item = page.getByRole("listitem").filter({ hasText: number });
  await expect(item).toContainText("Paid after the order was cancelled");
  await expect(item).toContainText(`payment tx-${number} at test`);
  await expectAccessible(page);
  await item.getByLabel("Refund reference").fill("RF-2026-0001");
  await item.getByRole("button", { name: `Mark refunded: ${number}` }).click();
  await expect(page.getByText(number)).toHaveCount(0);
  const [r] = await sql`SELECT r.status, r.provider_ref, p.status AS payment FROM refunds r JOIN payments p ON p.id = r.payment_id WHERE p.id = ${pay!.id}`;
  expect(r).toMatchObject({ status: "completed", provider_ref: "RF-2026-0001", payment: "refunded" });
  await sql.end();
});

test("verify a new shop, then suspend it", async ({ page }) => {
  const sql = db();
  await sql`UPDATE sellers SET verification_status = 'pending' WHERE slug = 'libreria-el-faro'`;
  const [faro] = await sql`SELECT id FROM sellers WHERE slug = 'libreria-el-faro'`;
  await sql`INSERT INTO listings (edition_id, seller_id, condition, price_minor, stock, status)
    SELECT id, ${faro!.id}, 'new', 6000000, 2, 'active' FROM editions WHERE slug = 'tres-veranos'`;

  await signUpAdmin(page, "Sam Sellers");
  await page.goto("/en/admin/sellers");
  const card = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Librería El Faro" }) });
  await expect(card.getByText("Waiting for verification")).toBeVisible();
  await expectAccessible(page);
  await card.getByRole("button", { name: "Verify Librería El Faro" }).click();
  await expect(card.getByText("Verified", { exact: true })).toBeVisible();

  await card.getByLabel("Commission %").fill("10");
  await card.getByRole("button", { name: "Save terms for Librería El Faro" }).click();
  await expect.poll(async () => (await sql`SELECT commission_bps FROM sellers WHERE id = ${faro!.id}`)[0]!.commission_bps).toBe(1000);

  await card.getByRole("button", { name: "Suspend Librería El Faro" }).click();
  await expect(card.getByText("Suspended")).toBeVisible();
  const active = await sql`SELECT 1 FROM listings WHERE seller_id = ${faro!.id} AND status = 'active'`;
  expect(active).toHaveLength(0);
  const log = await sql`SELECT action FROM audit_log WHERE subject_id = ${faro!.id} ORDER BY id`;
  expect(log.map((l) => l.action)).toEqual(expect.arrayContaining(["seller.verify", "seller.terms", "seller.suspend"]));
  await sql.end();
});

test("answer a reader who asked the assistant for a person", async ({ page }) => {
  const sql = db();
  const [conv] = await sql<{ id: string }[]>`
    INSERT INTO bot_conversations (locale, handed_off, messages)
    VALUES ('en', true, ${sql.json([
      { role: "user", text: "My copy of The Odyssey arrived with water damage", at: new Date().toISOString() },
      { role: "assistant", text: "I've passed this conversation to our team.", handoff: true, at: new Date().toISOString() },
    ])}) RETURNING id`;
  await signUpAdmin(page);
  await page.goto("/en/admin/support");
  await expect(page.getByRole("heading", { name: "Readers waiting for a person" })).toBeVisible();
  const item = page.getByRole("listitem").filter({ hasText: "My copy of The Odyssey arrived with water damage" });
  await expect(item).toBeVisible();
  await expectAccessible(page);
  await item.getByRole("button", { name: "Mark answered" }).click();
  await expect(item).toHaveCount(0);
  const [row] = await sql<{ handed_off: boolean }[]>`SELECT handed_off FROM bot_conversations WHERE id = ${conv!.id}`;
  expect(row!.handed_off).toBe(false);
  await sql.end();
});
