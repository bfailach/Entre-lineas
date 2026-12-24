# Running, operating and deploying Entre líneas

The [README](../README.md) covers a first local run. This page covers the rest: trying each role locally, the reader assistant, taking real payments, the Vercel setup and the static demo.

## Buying and selling locally

Checkout works with no payment keys: `PAYMENTS_PROVIDER=test` (the default) sends you to a practice page where you approve or decline. Production refuses it unless `ALLOW_TEST_PAYMENTS=true`, which also has to be set to run the e2e tests against `npm run start`.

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

The assistant at `/help` works without any AI service: it recognizes order, shipping, returns, payment and recommendation questions in English and Spanish and answers from the help topics (`src/lib/support/policies.ts`), the catalog and the signed-in reader's own orders. Readers who ask for a person show up in `/admin/support`. Conversations are kept in `bot_conversations`. The scheduled `/api/cron` call deletes them 90 days after the last message; `SUPPORT_RETENTION_DAYS` changes the period, and the privacy topic in `/help` shows the same number. A conversation waiting for a person stays until an admin marks it answered.

### Connecting a language model

A model can write the answers instead, using the same data as tools. If it fails, takes too long or declines, the rule-based answer is used.

| Variable | Use |
| --- | --- |
| `SUPPORT_AI_PROVIDER` | `none` keeps the rules even if a key is set. `anthropic` is the only adapter for now. Empty: the adapter whose key is set, if any |
| `ANTHROPIC_API_KEY` | Key for the `anthropic` adapter. The provider charges for each message |
| `SUPPORT_BOT_MODEL` | Model name for the adapter. Empty: its default |

What leaves the store when a model is connected: the reader's message, up to 12 earlier messages of that conversation, the help topics, and the results of the tools the model asks for (books, and the number, titles, sellers and shipping status of the reader's own orders). The privacy topic in `/help` tells readers so. Before connecting one for real customers, check the provider's terms on data retention and the rules for sending personal data abroad under Ley 1581 de 2012; that needs a person with legal knowledge.

To use another provider, write a file in `src/lib/support/ai/` that implements `ModelAdapter` (one function: a request with the instructions, tools and messages; an answer with text or tool calls) and add it to `config.ts` and `index.ts`. The instructions, the tools and their limits are in `assistant.ts` and don't change. If the `anthropic` adapter isn't needed any more, delete `ai/anthropic.ts` and run `npm uninstall @anthropic-ai/sdk`; the assistant goes on with the rules.

## Going live with payments

1. Set `PAYMENTS_PROVIDER` to `wompi` or `mercadopago` and fill in that provider's keys (see `.env.example`).
2. Point the provider's webhook at `$APP_URL/api/webhooks/wompi` or `/api/webhooks/mercadopago`. Orders are marked paid only by a verified webhook, never by the return URL.
3. Schedule `GET /api/cron` every 5 minutes with `Authorization: Bearer $CRON_SECRET`. It cancels unpaid orders after their 30-minute stock hold, retries emails, deletes old assistant conversations, checks price alerts (new listings also check them right away) and refreshes the word list behind “Did you mean”.
4. Check `/admin/payouts` for refunds to make. They appear when a buyer pays after the order was cancelled, or pays another amount. The app doesn't send refunds: make them in the provider's dashboard and record the reference.
5. Refunds and chargebacks that start at the provider are written to `audit_log` as `payment.reversed_at_provider`. The app doesn't change the order or the seller's payout, so watch the provider's dashboard too.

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
