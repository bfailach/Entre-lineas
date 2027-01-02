import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { config } from "dotenv";
import postgres from "postgres";

config({ path: ".env.local" });

const axe = (page: Page) => new AxeBuilder({ page } as unknown as ConstructorParameters<typeof AxeBuilder>[0]);
async function expectAccessible(page: Page) {
  await page.waitForLoadState("networkidle");
  await expect(page).toHaveTitle(/\S/);
  const results = await axe(page).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}

const db = () => postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
const SLUG = "the-republic";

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
  await page.getByLabel("Password").fill("correct horse battery staple");
  await page.getByRole("checkbox", { name: /I accept/ }).check();
  await page.getByRole("button", { name: "Create account" }).last().click();
  await expect(page.getByRole("heading", { name: `Hello, ${name}` })).toBeVisible();
}

const ISBN = "9789581000005"; // The Republic

/** Signs up a second account that runs Valen Lee's shelf, and lists the book through the seller panel. */
async function listAsSeller(browser: Browser, condition: string, price: number) {
  const page = await browser.newPage();
  const email = `seller-${Date.now()}@example.test`;
  await signUp(page, email, "Valen Seller");
  const sql = db();
  await sql`INSERT INTO seller_members (seller_id, user_id, role)
    SELECT s.id, u.id, 'owner' FROM sellers s, users u WHERE s.slug = 'valen-lee' AND u.email = ${email}`;
  await page.goto("/en/sell/listings");
  await page.getByText("List a book").click();
  await page.getByLabel("ISBN-13").fill(ISBN);
  await page.locator('select[name="condition"]').selectOption(condition);
  await page.getByLabel("Price (COP)").fill(String(price));
  await page.getByRole("button", { name: "Publish listing" }).click();
  await expect(page.getByText("Listing published.")).toBeVisible();
  const [l] = await sql<{ id: string }[]>`
    SELECT l.id FROM listings l JOIN audit_log a ON a.subject_id = l.id::text AND a.action = 'listing.create'
    JOIN users u ON u.id = a.actor_user_id WHERE u.email = ${email} ORDER BY l.created_at DESC LIMIT 1`;
  await sql.end();
  await page.close();
  return l!.id;
}

/** Opens the book page and picks the given listing in the chooser (prices on the page may carry a promotion). */
async function chooseListing(page: Page, listingId: string) {
  const chosen = page.locator(`input[name="listingId"][value="${listingId}"]`);
  await expect(async () => {
    await page.goto(`/en/books/${SLUG}`); // the catalog cache refreshes in the background after a new listing
    const offers = page.locator("button[aria-pressed]").filter({ hasText: "valen.lee" });
    for (let i = 0; i < (await offers.count()); i++) {
      await offers.nth(i).click();
      if ((await chosen.count()) === 1) return;
    }
    throw new Error("listing not in the chooser yet");
  }).toPass({ timeout: 20_000 });
}

async function buy(page: Page, listingId: string) {
  await chooseListing(page, listingId);
  await page.getByRole("button", { name: "Buy now" }).click();
  await expect(page).toHaveURL(/\/en\/checkout/);
  // A new reader has no address yet.
  await page.getByLabel("Street address").fill("Calle 85 # 11-53, Apto 402");
  await page.getByLabel("Department").selectOption("Bogotá D.C.");
  await page.getByLabel("City", { exact: true }).selectOption("Bogotá");
  await page.getByLabel("Postal code").fill("110221");
  await page.getByLabel("Phone for the carrier").fill("+57 300 555 0101");
  await page.getByRole("button", { name: "Save address" }).click();
  await page.getByRole("button", { name: /Place order/ }).click();
  await page.getByRole("button", { name: "Approve payment" }).click();
  await expect(page.getByRole("heading", { name: "Thank you. It's on its way." })).toBeVisible();
  return (await page.getByRole("status").textContent())!.match(/EL-\d{6}-[A-Z0-9]{6}/)![0];
}

test("save a book, set an alert, share a list", async ({ page, browser }) => {
  test.setTimeout(90_000); // includes a second account that lists the book
  const email = `saver-${Date.now()}@example.test`;
  await signUp(page, email, "Sara Saves");

  await page.goto(`/en/books/${SLUG}`);
  await page.getByRole("button", { name: "♡ Save to list" }).click();
  await expect(page.getByRole("button", { name: "♥ Saved" })).toHaveAttribute("aria-pressed", "true");

  await page.getByText("Alert me").click();
  await page.getByLabel("Tell me when it's at or under (COP)").fill("15000");
  await page.getByRole("button", { name: "Create alert" }).click();
  await expect(page.getByText(/Alert on · /)).toBeVisible();
  await expectAccessible(page);

  await page.goto("/en/saved");
  await expect(page.getByRole("link", { name: "The Republic" }).first()).toBeVisible();
  await expect(page.getByText(/under .*15,000/)).toBeVisible();
  await expectAccessible(page);

  // A seller lists a copy under the price: the alert mails once, however often the checks run.
  const cheap = await listAsSeller(browser, "acceptable", 14000);
  const sql = db();
  const alerts = () => sql`SELECT 1 FROM email_outbox WHERE to_email = ${email} AND template = 'price_alert'`;
  await expect.poll(async () => (await alerts()).length).toBe(1);
  const cron = () => page.request.get("/api/cron", { headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` } });
  expect((await cron()).ok()).toBe(true);
  expect((await alerts()).length).toBe(1);
  await sql`UPDATE listings SET status = 'paused' WHERE id = ${cheap}`; // keep the book page as seeded
  await page.goto("/en/saved");

  // Lists: make one, move the book there, share it.
  await page.getByLabel("New list name").fill("For the beach");
  await page.getByRole("button", { name: "Create list" }).click();
  await expect(page.getByRole("link", { name: "For the beach 0" })).toBeVisible();
  await page.getByRole("link", { name: "Saved 1" }).click();
  await expect(page.getByRole("heading", { name: "Saved", exact: true })).toBeVisible();
  await page.getByLabel(/Move The Republic to/).selectOption({ label: "For the beach" });
  await page.getByRole("button", { name: "Move The Republic", exact: true }).click();
  await expect(page.getByRole("link", { name: "For the beach 1" })).toBeVisible();
  await page.getByRole("link", { name: /For the beach/ }).first().click();
  await expect(page).toHaveURL(/[?&]list=/);
  await expect(page.getByRole("heading", { name: "For the beach" })).toBeVisible();
  await page.getByRole("button", { name: "Share this list" }).click();
  await expect(page.getByRole("button", { name: "Stop sharing" })).toBeVisible();
  const publicUrl = await page.getByText("Anyone with this link can see it:").getByRole("link").getAttribute("href");
  await sql.end();

  const strangerCtx = await browser.newContext();
  const stranger = await strangerCtx.newPage();
  await stranger.goto(new URL(publicUrl!).pathname);
  await expect(stranger.getByRole("heading", { name: "For the beach" })).toBeVisible();
  await expect(stranger.getByText("A list by Sara", { exact: true })).toBeVisible();
  await expectAccessible(stranger);

  await page.getByRole("button", { name: "Stop sharing" }).click();
  await expect(page.getByRole("button", { name: "Share this list" })).toBeVisible();
  await stranger.goto(new URL(publicUrl!).pathname); // streamed pages answer 200 and render the not-found page
  await expect(stranger.getByRole("heading", { name: "For the beach" })).toHaveCount(0);
  await expect(stranger.getByText("404")).toBeVisible();
  await strangerCtx.close();
});

test("buy a copy with notes: card stamps, margins, review, shared receipt", async ({ page, browser }) => {
  test.setTimeout(120_000); // the whole reader journey, with axe on every page
  const price = 5_000 + (Date.now() % 50) * 100; // cheapest offer, so it's in the chooser
  const listingId = await listAsSeller(browser, "good", price);
  const sql = db();
  await sql`UPDATE listings SET has_marginalia = true WHERE id = ${listingId}`;
  const [c] = await sql<{ id: string }[]>`INSERT INTO copies (listing_id) VALUES (${listingId}) RETURNING id`;
  await sql`INSERT INTO margin_notes (copy_id, reader_seq, page, body, moderation_status) VALUES (${c!.id}, 1, 12, 'The sea is the third sister.', 'approved')`;
  await sql.end();
  const copyId = c!.id;
  await signUp(page, `reader-${Date.now()}@example.test`, "Rosa Margen");
  const orderNumber = await buy(page, listingId);

  // Reader card: first book and a copy with notes.
  await page.goto("/en/account/card");
  const earned = (name: string) => expect(page.getByRole("listitem").filter({ hasText: name })).toContainText(/\d{4}/); // earned stamps show a date
  await earned("First book");
  await earned("Read between the lines");
  await expectAccessible(page);

  // The copy is now hers: read the earlier note and add one.
  await page.goto("/en/account/copies");
  await expect(page.getByText("1 reader · 1 note")).toBeVisible();
  await expectAccessible(page);
  await page.goto(`/en/account/copies/${copyId}`);
  await expect(page.getByText("The sea is the third sister.")).toBeVisible();
  await page.getByLabel("Page (optional)").fill("40");
  await page.getByLabel("Your note").fill("I read this on a bus to Villa de Leyva.");
  await page.getByRole("button", { name: "Add note" }).click();
  await expect(page.getByText("Added to the margin.")).toBeVisible();
  await page.reload();
  await expect(page.getByText("I read this on a bus to Villa de Leyva.")).toBeVisible();
  await expectAccessible(page);

  // A verified review; one with a link waits for a moderator.
  await page.goto(`/en/books/${SLUG}`);
  await expect(page.getByText(/You bought this book here/)).toBeVisible();
  await page.locator("label").filter({ hasText: "4 stars" }).click();
  await page.getByLabel("Title (optional)").fill("Salt in every page");
  await page.getByRole("button", { name: "Publish review" }).click();
  await expect(page.getByText("Published. Thank you.")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Edit your review" })).toBeVisible();
  await expect(page.getByText("Salt in every page")).toBeVisible();
  await expectAccessible(page);

  await page.goto("/en/account/card");
  await earned("Left a note");
  await earned("First review");

  // Receipt: private until shared, and only the share link opens it.
  await page.goto(`/en/account/orders/${orderNumber}`);
  await page.getByRole("link", { name: "Receipt" }).click();
  await expect(page.getByRole("heading", { name: "Rosa's books" })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("button", { name: "Turn on sharing" }).click();
  const link = page.getByRole("region", { name: "Share your receipt" }).getByRole("link");
  const url = new URL((await link.getAttribute("href"))!).pathname;

  const strangerCtx = await browser.newContext();
  const stranger = await strangerCtx.newPage();
  await stranger.goto(url);
  await expect(stranger.getByRole("heading", { name: "Rosa's books" })).toBeVisible();
  await expect(stranger.getByText("The Republic").first()).toBeVisible();
  await expect(stranger.getByText(/Calle 85/)).toHaveCount(0);
  await expectAccessible(stranger);

  await page.getByRole("button", { name: "Stop sharing" }).click();
  await expect(page.getByRole("button", { name: "Turn on sharing" })).toBeVisible();
  await stranger.goto(url);
  await expect(stranger.getByRole("heading", { name: "Rosa's books" })).toHaveCount(0);
  await expect(stranger.getByText("404")).toBeVisible();
  await strangerCtx.close();

  // Picks appear on the home page once there's a purchase to learn from.
  await page.goto("/en");
  await expect(page.getByRole("heading", { name: "Picked for you" })).toBeVisible();
  // Favorites first, then the reader's own picks, then the occasion's when there is one.
  const sections = await page.locator("main section[aria-labelledby]").evaluateAll((els) => els.map((e) => e.getAttribute("aria-labelledby")));
  expect(sections.slice(0, 3)).toEqual(["hero", "best", "picks"]);
  await expectAccessible(page);
});

test("other readers can mark a review helpful or report it, once", async ({ page }) => {
  const sql = db();
  const [r] = await sql<{ id: string; helpful: number }[]>`
    SELECT r.id, r.helpful_count AS helpful FROM reviews r JOIN editions e ON e.id = r.edition_id
    WHERE e.slug = ${SLUG} AND r.status = 'published' ORDER BY r.helpful_count DESC, r.created_at DESC LIMIT 1`; // first on the page
  test.skip(!r, "the seed has no published review for this book");
  await signUp(page, `voter-${Date.now()}@example.test`, "Vera Vota");
  await page.goto(`/en/books/${SLUG}`);
  const helpful = page.getByRole("button", { name: /^Helpful/ }).first();
  await helpful.click();
  await expect.poll(async () => (await sql`SELECT helpful_count FROM reviews WHERE id = ${r!.id}`)[0]!.helpful_count).toBe(r!.helpful + 1);
  await page.getByRole("button", { name: /^Helpful/ }).first().click();
  await page.waitForLoadState("networkidle");
  expect((await sql`SELECT helpful_count FROM reviews WHERE id = ${r!.id}`)[0]!.helpful_count).toBe(r!.helpful + 1);
  await page.getByRole("button", { name: "Report" }).first().click();
  await expect(page.getByText("Thanks. A moderator will look at it.")).toBeVisible();
  await sql.end();
});
