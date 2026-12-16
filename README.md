# Entre líneas

An online book marketplace for Colombia: new and used books from bookshops, publishers and readers, in English and Spanish. Used copies can carry **marginalia**, the notes earlier readers left, which travel with the copy.

Built so far: the catalog and book page (phase 1); cart, checkout, payments, orders and the seller panel (phase 2); and the reader side (phase 3): saved books and shareable lists, price and stock alerts, reviews marked “Verified purchase”, picks from past purchases, notes in the margins of used copies you own, a reader card with stamps, and a shareable receipt for each order; and the admin panel (phase 4): an overview, a promotions builder with a calendar of special days, a moderation queue, seller payouts and seller verification; and search and help (phase 5): suggestions as you type, search that forgives typos with “Did you mean”, a help center, and a reader assistant that checks orders, finds and recommends books, and hands off to the team.

## Stack

| Layer | Choice |
| --- | --- |
| Web | Next.js 16 (App Router, Cache Components), React 19, TypeScript |
| Styling | Tailwind CSS 4 with the Ink blue design tokens (`src/app/globals.css`) |
| Database | PostgreSQL 16 + `pg_trgm` + `pgvector`, Drizzle ORM, SQL migrations in `drizzle/` |
| Auth | Better Auth: passkeys, email + password, TOTP 2-step with backup codes, DB rate limiting |
| i18n | next-intl, locale in the URL (`/en`, `/es`), messages in `messages/` |
| Tests | Vitest (unit + DB integrity), Playwright (end to end, axe WCAG 2.2 AA) |

## Run it locally

Requirements: Node 22, PostgreSQL 16 with the `vector` and `pg_trgm` extensions available.

```bash
cp .env.example .env.local        # then fill BETTER_AUTH_SECRET and FIELD_ENCRYPTION_KEY
npm install
npm run db:migrate                # creates every table, constraint and trigger
npm run db:seed                   # demo catalog (fictional books, sellers, marginalia)
npm run dev                       # http://localhost:3000
```

`npm run db:seed -- --bulk=50000` adds 50,000 synthetic editions (about 125,000 listings) to check query speed.

### Buying and selling locally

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

### The reader assistant

The assistant at `/help` works with no AI key: it recognizes order, shipping, returns, payment and recommendation questions in English and Spanish and answers from the help topics (`src/lib/support/policies.ts`), the catalog and the signed-in reader's own orders. Set `ANTHROPIC_API_KEY` to have Claude answer instead, with the same data as tools; if Claude fails or declines, the rule-based answer is used. Readers who ask for a person show up in `/admin/support`. Conversations are kept in `bot_conversations`.

### Going live with payments

1. Set `PAYMENTS_PROVIDER` to `wompi` or `mercadopago` and fill in that provider's keys (see `.env.example`).
2. Point the provider's webhook at `$APP_URL/api/webhooks/wompi` or `/api/webhooks/mercadopago`. Orders are marked paid only by a verified webhook, never by the return URL.
3. Schedule `GET /api/cron` every 5 minutes with `Authorization: Bearer $CRON_SECRET`. It cancels unpaid orders after their 30-minute stock hold, retries emails, checks price alerts (new listings also check them right away) and refreshes the word list behind “Did you mean”.

### Deploy on Vercel (testing setup)

A free setup for trying the shop online: the app on Vercel (Hobby plan), Postgres on Neon (free plan, added from Vercel's Storage tab so it fills in `DATABASE_URL` and `DATABASE_URL_UNPOOLED`), and email through Resend (free plan). Payments stay on the practice provider.

- Vercel runs `npm run vercel-build`: `scripts/deploy-db.ts` applies the migrations over the direct connection, then `next build`. With `SEED_DEMO_DATA=true` it also loads the sample books, but only while the catalog is empty.
- Environment variables to set in Vercel: `BETTER_AUTH_SECRET`, `FIELD_ENCRYPTION_KEY`, `CRON_SECRET` (each `openssl rand -base64 32`), `BETTER_AUTH_URL` and `APP_URL` (the site's `https://…vercel.app` address), `PASSKEY_RP_ID` (that host name alone), `DATABASE_PREPARE=false`, `DATABASE_POOL_MAX=3`, `PAYMENTS_PROVIDER=test`, `ALLOW_TEST_PAYMENTS=true`, `SEED_DEMO_DATA=true`, `RESEND_API_KEY` and `EMAIL_FROM`.
- Until a domain is verified in Resend, `EMAIL_FROM` must be `Entre líneas <onboarding@resend.dev>`, and Resend delivers only to the address that owns the Resend account.
- Vercel's free plan runs its own cron once a day, so `.github/workflows/cron.yml` calls `/api/cron` every 5 minutes instead. It needs the repository variable `APP_URL` and the repository secret `CRON_SECRET` (same value as in Vercel).
- Vercel's Hobby plan is for non-commercial use. Move to Pro (or another host) before taking real payments, and switch `PAYMENTS_PROVIDER` to `wompi` or `mercadopago` with live keys then.

### Static demo on GitHub Pages

`.github/workflows/pages.yml` publishes a browse-only copy of the shop to GitHub Pages on every push to `main` (and weekly). It seeds a throwaway database with the sample books, runs the app, and saves the public pages in both languages as plain HTML (`scripts/static-demo.ts`). Sign-in, the cart, checkout, filters and the assistant need the server, so the demo explains that instead; the header search works on the saved books. To try it locally against a running app: `npm run demo:static -- --base=/Entre-lineas`, then serve `demo-out/` under that path.

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` / `build` / `start` | Next.js |
| `npm run db:generate` | New migration from schema changes in `src/db/schema` |
| `npm run db:migrate` | Apply migrations |
| `npm run db:seed` | Reset and load demo data (refuses to run with `NODE_ENV=production`) |
| `npm run seller:grant -- <email> <shop-slug> [role]` | Add an account to a shop's team |
| `npm test` | Unit tests, plus database integrity tests when `DATABASE_URL` is set |
| `npm run test:e2e` | Playwright against a production build (`npm run build` first) |
| `npm run typecheck` / `lint` | TypeScript and ESLint |

## Sample catalog and cover art

`npm run db:seed` loads 19 public-domain classics (The Republic, The Odyssey, Don Quijote, María and others) with their real authors and translators. Imprints, sellers and readers are made up.

Cover art comes from public-domain paintings, prints and photographs on Wikimedia Commons and in the Metropolitan Museum of Art's open-access collection. `node scripts/covers/fetch.mjs` reads `scripts/covers/sources.json`, keeps an image only if its source marks it public domain or CC0, crops it to 600×900 in `public/covers/<slug>.jpg` and records title, artist, license and source in `public/covers/credits.json`. The book page shows that credit under the cover. Run `npm run db:seed` again afterwards. Books without art keep their drawn covers.

## Where things live

```
src/app/[locale]/          pages: home, books, authors, publishers, sign-in, account (card, copies, orders, receipt), saved, lists, receipts, cart, checkout, sell (seller panel), admin
src/app/api/auth/          Better Auth endpoints
src/app/api/webhooks/      Wompi and Mercado Pago notifications (signature-checked)
src/app/api/cron/          stock-hold expiry, email retries, price alerts
src/lib/commerce/          cart, quote (pricing, shipping, arrival per package), orders (place, settle, ship), seller queries
src/lib/reader/            saved lists, alerts, reviews, marginalia, stamps, receipts, recommendations
src/lib/admin/             admin guard, dashboard, promotions, special days, moderation, payouts, sellers
src/lib/payments/          provider adapters: test, Wompi, Mercado Pago
src/lib/email/             outbox and EN/ES templates
src/components/ui/         Button, Tag, Stamp, fields (design system primitives)
src/components/book/       Cover, FlipCover, BackCover, OfferPicker (buy box)
src/components/reader/     save and alert tools, review form, note form, picks shelf, receipt slip
src/components/catalog/    filters form, stack + covers views, chips, pagination
src/db/schema/             data model (auth, catalog, marketplace, commerce)
src/lib/                   money, pricing (promotions), ETA, crypto, catalog queries
drizzle/                   SQL migrations (0001 adds append-only + double-entry triggers)
messages/                  en.json, es.json
tests/                     unit (vitest) and e2e (playwright + axe)
```

## Data model in one paragraph

A **work** is the abstract book; an **edition** is one ISBN with its covers and back-cover text; a **listing** is what a seller offers (condition, price in integer minor units, stock); a **copy** is one physical used book, and **margin notes** belong to the copy. Orders split into one **package per seller** so each gets its own arrival estimate. Money moves through **payments**, **payouts** (held until shipment) and an append-only, double-entry **ledger** enforced by database triggers.

## Security notes

- Passkeys and TOTP 2-step; passwords 12+ characters; sign-in and 2-step endpoints rate-limited in the database.
- Strict security headers and a CSP (`next.config.ts`). Card data never touches our servers: buyers pay on the provider's hosted page.
- Field-level AES-256-GCM encryption helper for addresses, phones and tax IDs (`src/lib/crypto.ts`).
- Ledger and audit log are append-only at the database level.
- Checkout re-prices inside one transaction with the listings locked, so a changed price or sold-out copy stops the order instead of overselling.
- Webhooks verify the provider's signature, check the amount to the centavo, and are de-duplicated, so a replayed notification changes nothing.
- All catalog filters are parsed and whitelisted (`src/lib/catalog/params.ts`) before reaching SQL, and SQL is parameterized.
