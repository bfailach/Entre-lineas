# Running, operating and deploying Entre líneas

The [README](../README.md) covers a first local run. This page covers the rest: trying each role locally, the reader assistant, taking real payments, the Vercel setup and the static demo.

## Buying and selling locally

Checkout works with no payment keys: `PAYMENTS_PROVIDER=test` (the default) sends you to a practice page where you approve or decline. Production refuses it unless `ALLOW_TEST_PAYMENTS=true`, which also has to be set, with `ALLOW_TEST_SMS=true`, to build and run the e2e tests against `npm run start`.

To see the seller panel, create an account at `/sign-in`, then add it to a seeded shop:

```bash
npm run seller:grant -- you@example.com libreria-la-lengua owner
```

To open the admin panel at `/admin`, make your account an admin (and `--revoke` to undo):

```bash
npm run admin:grant -- you@example.com
```

Payouts are recorded by hand for now: make the bank transfer, then mark the payouts paid in `/admin/payouts` with the transfer reference. That books the ledger and emails the seller.

Emails are logged to the server console until `RESEND_API_KEY` and `EMAIL_FROM` are set.

## The reader assistant

The assistant at `/help` works with no AI key: it recognizes order, shipping, returns, payment and recommendation questions in English and Spanish and answers from the help topics (`src/lib/support/policies.ts`), the catalog and the signed-in reader's own orders. Set `ANTHROPIC_API_KEY` to have Claude answer instead, with the same data as tools; if Claude fails or declines, the rule-based answer is used. Readers who ask for a person show up in `/admin/support`. Conversations are kept in `bot_conversations`.

## Going live with payments

1. Set `PAYMENTS_PROVIDER` to `wompi` or `mercadopago` and fill in that provider's keys (see `.env.example`).
2. Point the provider's webhook at `$APP_URL/api/webhooks/wompi` or `/api/webhooks/mercadopago`. Orders are marked paid only by a verified webhook, never by the return URL.
3. Schedule `GET /api/cron` every 5 minutes with `Authorization: Bearer $CRON_SECRET`. It cancels unpaid orders after their 30-minute stock hold, retries emails, checks price alerts (new listings also check them right away) and refreshes the word list behind “Did you mean”.

## Password reset by phone

Readers save and confirm a Colombian mobile under **Account → Security → Recovery phone**, and can then reset a forgotten password with a texted code at `/sign-in/forgot`. Email reset works for everyone, with or without a phone.

1. Create a [Twilio](https://www.twilio.com) account and get an SMS-capable number. For Colombia an international number works (carriers show a short code as the sender); names as senders are not supported.
2. In Twilio's Messaging geo permissions, allow Colombia and nothing else.
3. Set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` and `TWILIO_FROM` (the number, or a Messaging Service SID), then redeploy: the sign-in pages read them at build time.

Until those are set, production hides the phone options. Numbers and codes are keyed with `FIELD_ENCRYPTION_KEY`; changing that key disconnects saved phones.

## Deploy on Vercel (testing setup)

A free setup for trying the shop online: the app on Vercel (Hobby plan), Postgres on Neon (free plan, added from Vercel's Storage tab so it fills in `DATABASE_URL` and `DATABASE_URL_UNPOOLED`), and email through Resend (free plan). Payments stay on the practice provider.

- Vercel runs `npm run vercel-build`: `scripts/deploy-db.ts` applies the migrations over the direct connection, then `next build`. With `SEED_DEMO_DATA=true` it also loads the sample books, but only while the catalog is empty.
- Environment variables to set in Vercel: `BETTER_AUTH_SECRET`, `FIELD_ENCRYPTION_KEY`, `CRON_SECRET` (each `openssl rand -base64 32`), `BETTER_AUTH_URL` and `APP_URL` (the site's `https://…vercel.app` address), `PASSKEY_RP_ID` (that host name alone), `DATABASE_PREPARE=false`, `DATABASE_POOL_MAX=3`, `PAYMENTS_PROVIDER=test`, `ALLOW_TEST_PAYMENTS=true`, `SEED_DEMO_DATA=true`, `RESEND_API_KEY` and `EMAIL_FROM`.
- Until a domain is verified in Resend, `EMAIL_FROM` must be `Entre líneas <onboarding@resend.dev>`, and Resend delivers only to the address that owns the Resend account.
- Vercel's free plan runs its own cron once a day, so `.github/workflows/cron.yml` calls `/api/cron` every 5 minutes instead. It needs the repository variable `APP_URL` and the repository secret `CRON_SECRET` (same value as in Vercel).
- Vercel's Hobby plan is for non-commercial use. Move to Pro (or another host) before taking real payments, and switch `PAYMENTS_PROVIDER` to `wompi` or `mercadopago` with live keys then.

## Static demo on GitHub Pages

`.github/workflows/pages.yml` publishes a browse-only copy of the shop to GitHub Pages on every push to `main` (and weekly). It seeds a throwaway database with the sample books, runs the app, and saves the public pages in both languages as plain HTML (`scripts/static-demo.ts`). Sign-in, the cart, checkout, filters and the assistant need the server, so the demo explains that instead; the header search works on the saved books. To try it locally against a running app: `npm run demo:static -- --base=/Entre-lineas`, then serve `demo-out/` under that path.

## Behind Cloudflare

Rate limits key on the client's address. On Vercel the app trusts `x-vercel-forwarded-for` and `x-forwarded-for`, which Vercel sets itself. If the site is put behind Cloudflare, set `TRUST_CLOUDFLARE=true` so `cf-connecting-ip` is used; never set it otherwise, because any client can send that header.
