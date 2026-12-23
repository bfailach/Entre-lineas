import { createHmac } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { config } from "dotenv";
import postgres from "postgres";

config({ path: ".env.local" });

const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
test.beforeEach(() => sql`DELETE FROM rate_limits`);
test.afterAll(() => sql.end());

const hmac = (purpose: string, value: string) =>
  createHmac("sha256", Buffer.from(process.env.FIELD_ENCRYPTION_KEY!, "base64")).update(`${purpose}\0${value}`).digest("base64url");

const newPhone = () => `3${String(Math.floor(Math.random() * 1e9)).padStart(9, "0")}`;

/** Only a keyed hash of the code is stored and nothing is texted here, so find the code that matches it. */
async function textedCode(phone: string, purpose: "add" | "reset") {
  const e164 = `+57${phone}`;
  const latest = () => sql<{ code_hash: string }[]>`
    SELECT code_hash FROM phone_codes WHERE phone_hash = ${hmac("recovery-phone", e164)} AND purpose = ${purpose} ORDER BY created_at DESC LIMIT 1`;
  await expect.poll(async () => (await latest()).length).toBe(1);
  const [row] = await latest();
  for (let i = 0; i < 1_000_000; i++) {
    const code = String(i).padStart(6, "0");
    if (hmac(`phone-code:${purpose}`, `${e164}:${code}`) === row!.code_hash) return code;
  }
  throw new Error("no code matches");
}
const wrong = (code: string) => (code === "000000" ? "000001" : "000000");

async function signUp(page: Page, email: string, password: string) {
  await page.goto("/en/sign-in");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByLabel("Name on your reader card").fill("Phone Reader");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("checkbox", { name: /I accept/ }).check();
  await page.getByRole("button", { name: "Create account" }).last().click();
  await expect(page.getByRole("heading", { name: "Hello, Phone Reader" })).toBeVisible();
}

const box = (page: Page) => page.locator("section").filter({ has: page.getByRole("heading", { name: "Security" }) });

async function addPhone(page: Page, phone: string, password: string) {
  await box(page).getByLabel("Mobile phone").fill(phone);
  await box(page).locator("form").filter({ has: page.getByLabel("Mobile phone") }).getByLabel(/Your password/).fill(password);
  await box(page).getByRole("button", { name: "Text me a code" }).click();
}

async function askReset(page: Page, phone: string) {
  await page.goto("/en/sign-in/forgot");
  await page.getByRole("button", { name: "By phone" }).click();
  await page.getByLabel("Mobile phone").fill(phone);
  await page.getByRole("button", { name: "Text me a code" }).click();
  await expect(page.getByText(/a code is on its way/)).toBeVisible();
  await expect(page.getByLabel("Code")).toHaveValue("");
}

test("save a recovery phone, then reset a forgotten password with a texted code", async ({ page }) => {
  const email = `phone-${Date.now()}@example.test`;
  const phone = newPhone();
  await signUp(page, email, "first password that is long");

  // The account's password is needed to add a phone.
  await addPhone(page, phone, "not my password at all");
  await expect(page.getByText("That password isn't right.")).toBeVisible();
  await addPhone(page, phone, "first password that is long");
  const addCode = await textedCode(phone, "add");
  await page.getByLabel("Enter the 6-digit code to finish").fill(wrong(addCode));
  await page.getByRole("button", { name: "Save this phone" }).click();
  await expect(page.getByText(/That code is wrong/)).toBeVisible();
  await page.getByLabel("Enter the 6-digit code to finish").fill(addCode);
  await page.getByRole("button", { name: "Save this phone" }).click();
  await expect(page.getByText(`texted to ••• ${phone.slice(-4)}`)).toBeVisible();
  // Nothing in the database holds the number in the clear.
  const [stored] = await sql`SELECT phone_ciphertext, phone_hash FROM recovery_phones r JOIN users u ON u.id = r.user_id WHERE u.email = ${email}`;
  expect(JSON.stringify(stored)).not.toContain(phone);
  await page.getByRole("button", { name: "Sign out" }).click();

  await askReset(page, `+57 ${phone.slice(0, 3)} ${phone.slice(3)}`);
  const code = await textedCode(phone, "reset");
  await page.getByLabel("Code").fill(wrong(code));
  await page.getByRole("button", { name: "Check the code" }).click();
  await expect(page.getByText(/That code is wrong/)).toBeVisible();
  await page.getByLabel("Code").fill(code);
  await page.getByRole("button", { name: "Check the code" }).click();
  await expect(page.getByRole("heading", { name: "Choose a new password" })).toBeVisible();
  await page.getByLabel("New password", { exact: true }).fill("second password that is long");
  await page.getByRole("button", { name: "Save the new password" }).click();
  await expect(page.getByText(/Your password is changed/)).toBeVisible();

  // The code works once, and the owner is told by email about both changes.
  const again = await page.request.post("/api/auth/recovery-phone/verify", { data: { phone, code }, headers: { origin: "http://localhost:3000" } });
  expect(again.status()).toBe(400);
  await expect
    .poll(async () => (await sql`SELECT payload->>'kind' AS kind FROM email_outbox WHERE to_email = ${email} ORDER BY created_at`).map((r) => r.kind))
    .toEqual(["phone_added", "password_changed"]);

  await page.goto("/en/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("second password that is long");
  await page.getByRole("button", { name: "Sign in" }).last().click();
  await expect(page.getByRole("heading", { name: "Hello, Phone Reader" })).toBeVisible();

  await box(page).getByRole("button", { name: "Remove" }).last().click();
  await expect(box(page).getByLabel("Mobile phone")).toBeVisible();
});

test("five wrong guesses use the code up, and five codes a day are the limit", async ({ page }) => {
  const phone = newPhone();
  const email = `guess-${Date.now()}@example.test`;
  await signUp(page, email, "first password that is long");
  await addPhone(page, phone, "first password that is long");
  await page.getByLabel("Enter the 6-digit code to finish").fill(await textedCode(phone, "add"));
  await page.getByRole("button", { name: "Save this phone" }).click();
  await expect(page.getByText(`texted to ••• ${phone.slice(-4)}`)).toBeVisible();

  const post = async (path: string, data: object) => {
    await sql`DELETE FROM rate_limits`;
    return (await page.request.post(`/api/auth/recovery-phone/${path}`, { data, headers: { origin: "http://localhost:3000" } })).status();
  };
  expect(await post("forgot", { phone })).toBe(200);
  const code = await textedCode(phone, "reset");
  // At the same time, so a race can't buy extra guesses.
  await Promise.all(Array.from({ length: 5 }, () => post("verify", { phone, code: wrong(code) })));
  expect(await post("verify", { phone, code })).toBe(400);

  const codes = async () => (await sql`SELECT 1 FROM phone_codes p JOIN users u ON u.id = p.user_id WHERE u.email = ${email} AND p.purpose = 'reset'`).length;
  for (let i = 0; i < 6; i++) expect(await post("forgot", { phone })).toBe(200);
  await expect.poll(codes).toBe(5);
});

test("an unknown number gets the same answer, and a bad one is explained", async ({ page }) => {
  await page.goto("/en/sign-in/forgot");
  await page.getByRole("button", { name: "By phone" }).click();
  await page.getByLabel("Mobile phone").fill("601 234 5678");
  await page.getByRole("button", { name: "Text me a code" }).click();
  await expect(page.getByText(/10 digits, starting with 3/)).toBeVisible();
  await askReset(page, newPhone());
  await page.getByLabel("Code").fill("123456");
  await page.getByRole("button", { name: "Check the code" }).click();
  await expect(page.getByText(/That code is wrong/)).toBeVisible();
});

test("the phone steps have no WCAG 2.2 AA violations @mobile", async ({ page }) => {
  const check = async () => {
    const r = await new AxeBuilder({ page } as unknown as ConstructorParameters<typeof AxeBuilder>[0]).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
  };
  await page.goto("/es/sign-in/forgot");
  await page.getByRole("button", { name: "Por celular" }).click();
  await check();
  await page.getByRole("textbox", { name: "Celular" }).fill(newPhone());
  await page.getByRole("button", { name: "Enviar el código" }).click();
  await expect(page.getByText(/el código va en camino/)).toBeVisible();
  await check();
});
