import { createHmac } from "node:crypto";
import { expect, test } from "@playwright/test";
import { config } from "dotenv";
import postgres from "postgres";

config({ path: ".env.local" });

// Sign-in endpoints are rate-limited per IP; every test starts with a clean window.
test.beforeEach(async () => {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
  await sql`DELETE FROM rate_limits`;
  await sql.end();
});

function base32Decode(s: string) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const c of s.replace(/=+$/, "").toUpperCase()) bits += alphabet.indexOf(c).toString(2).padStart(5, "0");
  return Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
}
function totp(secret: string, at = Date.now()) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 30000)));
  const h = createHmac("sha1", base32Decode(secret)).update(counter).digest();
  const o = h[h.length - 1]! & 0xf;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

test("sign up, turn on 2-step, sign in with password + code, add a passkey and sign in with it", async ({ page, context, browserName }) => {
  test.skip(browserName !== "chromium", "virtual authenticator is Chromium-only");
  const email = `e2e-${Date.now()}@example.test`;
  const password = "correct horse battery staple";

  // Virtual passkey authenticator
  const cdp = await context.newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true },
  });

  await page.goto("/en/sign-in");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByLabel("Name on your reader card").fill("Test Reader");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("checkbox", { name: /I accept/ }).check();
  await page.getByRole("button", { name: "Create account" }).last().click();
  await expect(page.getByRole("heading", { name: "Hello, Test Reader" })).toBeVisible();

  // 2-step
  await page.getByLabel(/Your password/).first().fill(password);
  await page.getByRole("button", { name: "Turn on 2-step verification" }).click();
  const secret = (await page.locator("code").textContent())!.trim();
  await page.getByLabel("Enter the 6-digit code to finish").fill(totp(secret));
  await page.getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByText(/Backup codes/)).toBeVisible();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByText(/^On\./)).toBeVisible();

  // Sign out, then password + TOTP
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/en$/); // signed out; leaving earlier would cancel the request
  await page.goto("/en/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).last().click();
  await expect(page.getByRole("heading", { name: "2-step check" })).toBeVisible();
  await page.getByLabel("Code").fill(totp(secret));
  await page.getByRole("checkbox", { name: /Trust this device/ }).uncheck();
  await page.getByRole("button", { name: "Verify and continue" }).click();
  await expect(page.getByRole("heading", { name: "Hello, Test Reader" })).toBeVisible();

  // Passkey (signing in with a passkey counts as two factors, so no code is asked)
  await page.getByRole("button", { name: "Add a passkey" }).click();
  await expect(page.getByText("Passkey added.")).toBeVisible();

  // Sign out, then passkey
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/en$/); // signed out; leaving earlier would cancel the request
  await page.goto("/en/sign-in");
  await page.getByRole("button", { name: "Continue with a passkey" }).click();
  await expect(page.getByRole("heading", { name: "Hello, Test Reader" })).toBeVisible();
});

test("wrong password shows an error, never which field was wrong", async ({ page }) => {
  await page.goto("/en/sign-in");
  await page.getByLabel("Email").fill("nobody@example.test");
  await page.getByLabel("Password").fill("not the right password");
  await page.getByRole("button", { name: "Sign in" }).last().click();
  await expect(page.getByRole("alert").filter({ hasText: /\w/ })).toHaveText(/couldn't sign you in/);
});

test("account page sends signed-out visitors to sign in", async ({ page }) => {
  await page.goto("/en/account");
  await expect(page).toHaveURL(/\/en\/sign-in/);
});

test("forgot password: ask for a link, choose a new password, sign in with it", async ({ page }) => {
  const email = `reset-${Date.now()}@example.test`;
  await page.goto("/en/sign-in");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByLabel("Name on your reader card").fill("Reset Reader");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("first password that is long");
  await page.getByRole("checkbox", { name: /I accept/ }).check();
  await page.getByRole("button", { name: "Create account" }).last().click();
  await expect(page.getByRole("heading", { name: "Hello, Reset Reader" })).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();

  await page.goto("/en/sign-in");
  await page.getByRole("link", { name: "Forgot your password?" }).click();
  await expect(page.getByRole("heading", { name: "Reset your password" })).toBeVisible();
  // The sign-in page stays in the DOM, hidden, after a client-side navigation: ask by role.
  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page.getByRole("button", { name: "Send the link" }).click();
  await expect(page.getByText(/a link is on its way/)).toBeVisible();

  // The email isn't sent in CI; read the token Better Auth stored.
  const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
  const [row] = await sql<{ identifier: string }[]>`
    SELECT v.identifier FROM verifications v JOIN users u ON u.id = v.value
    WHERE u.email = ${email} AND v.identifier LIKE 'reset-password:%' ORDER BY v.created_at DESC LIMIT 1`;
  await sql.end();
  const token = row!.identifier.slice("reset-password:".length);

  await page.goto(`/en/sign-in/reset?token=${token}`);
  await page.getByLabel("New password", { exact: true }).filter({ visible: true }).fill("second password that is long");
  await page.getByRole("button", { name: "Save the new password" }).click();
  await expect(page.getByText(/Your password is changed/)).toBeVisible();

  // The owner is told by email.
  const db = postgres(process.env.DATABASE_URL!, { max: 1 });
  await expect.poll(async () => (await db`SELECT 1 FROM email_outbox WHERE to_email = ${email} AND template = 'password_changed'`).length).toBe(1);
  await db.end();

  // The link works once.
  await page.goto(`/en/sign-in/reset?token=${token}`);
  await page.getByLabel("New password", { exact: true }).filter({ visible: true }).fill("third password that is long");
  await page.getByRole("button", { name: "Save the new password" }).click();
  await expect(page.getByText(/expired or was already used/)).toBeVisible();

  await page.goto("/en/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("second password that is long");
  await page.getByRole("button", { name: "Sign in" }).last().click();
  await expect(page.getByRole("heading", { name: "Hello, Reset Reader" })).toBeVisible();
});
