<div align="center">

<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/logo-dark.png">
    <img src="docs/brand/logo-light.png" alt="Entre líneas" width="382" height="80">
  </picture>
</h1>

**A bilingual book marketplace for Colombia, where used copies keep the notes their readers left in the margins.**

[![CI](https://github.com/bfailach/entre-lineas/actions/workflows/ci.yml/badge.svg)](https://github.com/bfailach/entre-lineas/actions/workflows/ci.yml)
[![Static demo](https://github.com/bfailach/entre-lineas/actions/workflows/pages.yml/badge.svg)](https://bfailach.github.io/Entre-lineas/en/)
![Next.js 16](https://img.shields.io/badge/Next.js-16-000?logo=nextdotjs)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
![PostgreSQL 16](https://img.shields.io/badge/PostgreSQL-16-4169e1?logo=postgresql&logoColor=white)
![WCAG 2.2 AA](https://img.shields.io/badge/WCAG_2.2-AA_tested-1F3FA8)
![License: all rights reserved](https://img.shields.io/badge/license-all_rights_reserved-lightgrey)

[**Live store**](https://entre-lineas-blond-sigma.vercel.app) · [**Static demo**](https://bfailach.github.io/Entre-lineas/en/) · [Run it locally](#run-it-locally) · [Architecture](#architecture)

<img src="docs/screenshots/home.png" alt="The Entre líneas home page: a hero that reads “Books that already have a story”, three classic covers and a shelf of new arrivals" width="900">

</div>

## About

Entre líneas (“between the lines”) is an online marketplace where bookshops, publishers and readers sell new and used books, in English and Spanish, with prices in Colombian pesos. Its twist is **marginalia**: a used copy carries the notes earlier readers wrote in it, buyers can choose the copy whose notes they want, and those notes pass to the new owner with the book.

It is a full-stack application: catalog and search, a cart that splits orders into one package per seller, hosted checkout with webhook-verified payments, a seller panel, an admin panel with a promotions builder and moderation queue, reader accounts with passkeys and 2-step sign-in, and a reader assistant that can check orders and recommend books.

> **Try it.** The [live store](https://entre-lineas-blond-sigma.vercel.app) runs on practice payments, so you can create an account and “buy” a book: checkout ends on a practice page where you approve or decline, and no money moves. The [static demo](https://bfailach.github.io/Entre-lineas/en/) is a browse-only copy of the public pages.

## Screenshots

| Catalog | Book page |
| --- | --- |
| <img src="docs/screenshots/catalog.png" alt="Catalog with filters for format, condition, arrival date and price, and books shown as 3D covers with discount tags" width="440"> | <img src="docs/screenshots/book.png" alt="Book page for The Great Gatsby with a flip-able cover, a choice between a new and a used copy, and a buy box with the arrival date" width="440"> |
| **Reader assistant** | **Admin overview** |
| <img src="docs/screenshots/assistant.png" alt="Help page where the reader assistant answers “Do you have Moby Dick used?” with a book card" width="440"> | <img src="docs/screenshots/admin.png" alt="Admin overview with last week's sales, paid orders and commission, and a list of what needs attention" width="440"> |

<p align="center">
  <img src="docs/screenshots/phone-home.png" alt="Home page in Spanish on a phone" width="220">
  &nbsp;
  <img src="docs/screenshots/phone-book.png" alt="La Odisea book page in Spanish on a phone" width="220">
</p>

## Features

**For readers**
- Catalog search that forgives typos and missing accents, with “Did you mean”, suggestions as you type, and filters by format, condition, arrival date, price and copies with notes.
- A home page that follows the calendar: books for the nearest special day (Christmas gets its own festive panel), the best sellers of the last 30 days, or reader favorites while there are few sales, and shelves that don't repeat a book.
- Book pages with a cover you can flip to read the back, a choice of copies, and an arrival date for your city.
- Cart and checkout that split an order into one package per seller, each with its own shipping cost and arrival estimate.
- Saved books, shareable lists, and price and stock alerts by email.
- Reviews marked “Verified purchase”, margin notes on the used copies you own, a reader card that collects stamps, and a shareable receipt for each order.
- Sign-in with passkeys, or email and password with authenticator-app 2-step checks, backup codes and password reset.

**For sellers**
- A seller panel to list books by ISBN, set price, stock and condition, and ship packages with a carrier and tracking number.
- Payouts held until a package ships, then released after a hold period.

**For the people running the store**
- An admin panel with sales at a glance, a promotions builder with a calendar of special days, the books the home page shows for each of those days, a moderation queue for reviews and margin notes, seller verification, payouts, refunds to make, and support hand-offs from the assistant.

**Throughout**
- Every page in English and Spanish, with the language in the URL.
- Checked with axe against its WCAG 2.2 AA rules on every key page (automatic checks only), and reader settings for text size, high contrast, a more legible font and reduced motion.
- A reader assistant that answers from the help topics, the catalog and the reader's own orders. It works with written rules; a language model can be connected, and is optional.

## Tech stack

| Layer | Choice |
| --- | --- |
| Web | Next.js 16 (App Router, Cache Components, Server Actions), React 19, TypeScript |
| Styling | Tailwind CSS 4 with the “Ink blue” design tokens in `src/app/globals.css` |
| Database | PostgreSQL 16 with `pg_trgm` and `pgvector`, Drizzle ORM, SQL migrations in `drizzle/` |
| Auth | Better Auth: passkeys, email and password, TOTP 2-step with backup codes, database-backed rate limits |
| Payments | Hosted checkout from Wompi or Mercado Pago, plus a practice provider for testing |
| Email | Resend, through a transactional outbox with retries |
| Assistant | Rule-based answers, or an optional language model behind an adapter ([setup](docs/deployment.md#the-reader-assistant)) |
| i18n | next-intl, messages in `messages/en.json` and `messages/es.json` |
| Tests | Vitest (unit and database integrity), Playwright end to end with axe accessibility checks |
| Hosting | Vercel and Neon Postgres; a static copy on GitHub Pages |

## Architecture

```mermaid
flowchart LR
  Browser -->|pages, server actions| App[Next.js app on Vercel]
  App --> DB[(Postgres on Neon)]
  App -->|hosted checkout redirect| PSP[Wompi / Mercado Pago]
  PSP -->|signed webhook| App
  App -->|outbox| Resend[Resend email]
  App -.->|optional| AI[Language model]
  Cron[GitHub Actions, every 5 min] -->|/api/cron| App
```

**Data model in one paragraph.** A *work* is the abstract book; an *edition* is one ISBN with its covers and back-cover text; a *listing* is what a seller offers (condition, price in integer minor units, stock); a *copy* is one physical used book, and *margin notes* belong to the copy. Orders split into one *package per seller*, so each gets its own arrival estimate. Money moves through *payments*, *payouts* (held until shipment) and an append-only, double-entry *ledger* enforced by database triggers.

**How a purchase works.** Checkout re-prices the cart inside one transaction with the listings locked, holds the stock for 30 minutes and sends the reader to the provider's hosted page. The order is marked paid only by a signed webhook whose amount matches to the centavo; the return URL is never trusted. If the money arrives after the order was cancelled, the app books it and asks the team for a refund in the admin panel. A scheduled job releases stock from unpaid orders, retries emails and checks price alerts.

## Security

- Passkeys and TOTP 2-step; passwords of 12 characters or more, optionally checked against known breaches; one-hour, single-use password reset links that sign the account out everywhere.
- Sign-in, sign-up, 2-step and reset endpoints are rate-limited in the database, keyed on an address only the host can set.
- Strict security headers and a Content Security Policy (`next.config.ts`). Card data never reaches the app: buyers pay on the provider's page.
- Addresses and phone numbers are encrypted at the field level with AES-256-GCM (`src/lib/crypto.ts`).
- Webhooks verify the provider's signature, check the amount, and are de-duplicated, so a replayed notification changes nothing.
- The assistant finds out who the reader is from the session, never from the conversation, and its tools only read that reader's orders. If a language model is connected, the help page says so and what it receives.
- The ledger and audit log are append-only at the database level. Admin and seller rights are re-read from the database on every action.
- Catalog filters are parsed against an allow-list before they reach SQL, and all SQL is parameterized.

To report a vulnerability, see [SECURITY.md](SECURITY.md).

## Run it locally

You need Node 22 and PostgreSQL 16 with the `vector` and `pg_trgm` extensions available.

```bash
git clone https://github.com/bfailach/entre-lineas.git && cd entre-lineas
cp .env.example .env.local        # then fill BETTER_AUTH_SECRET and FIELD_ENCRYPTION_KEY
npm install
npm run db:migrate                # creates every table, constraint and trigger
npm run db:seed                   # demo catalog: 22 classics, fictional sellers and readers
npm run dev                       # http://localhost:3000
```

Checkout works without payment keys: it ends on a practice page where you approve or decline. Emails are printed to the console until `RESEND_API_KEY` and `EMAIL_FROM` are set.

To try the seller and admin panels, create an account at `/sign-in`, then:

```bash
npm run seller:grant -- you@example.com libreria-la-lengua owner
npm run admin:grant -- you@example.com
```

[docs/deployment.md](docs/deployment.md) covers the rest: the reader assistant, going live with Wompi or Mercado Pago, the Vercel and Neon setup, the scheduled job, and the static demo.

[docs/engineering-review.md](docs/engineering-review.md) records the December 2026 review: what was found, what was checked and what still needs a decision.

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` / `build` / `start` | Next.js |
| `npm run db:generate` | New migration from schema changes in `src/db/schema` |
| `npm run db:migrate` | Apply migrations |
| `npm run db:seed` | Reset and load demo data (refuses to run with `NODE_ENV=production`); `-- --bulk=50000` adds 50,000 synthetic editions to test query speed |
| `npm run seller:grant -- <email> <shop-slug> [role]` | Add an account to a shop's team |
| `npm run admin:grant -- <email> [--revoke]` | Make an account an admin, or undo it |
| `npm test` | Unit tests, plus tests of orders, payments, stock and database rules when `DATABASE_URL` is set. They add test shops and buyers, so use a development database |
| `npm run test:e2e` | Playwright against a production build (`npm run build` first) |
| `npm run typecheck` / `lint` | TypeScript and ESLint |
| `npm run demo:static` | Save the public pages as a static site (used by the Pages workflow) |

CI runs the type check, lint, unit tests, a production build and the full end-to-end suite against a real Postgres on every pull request.

## Project structure

```
src/app/[locale]/          pages: home, books, authors, publishers, sign-in, account, saved, lists,
                           receipts, cart, checkout, help, sell (seller panel), admin
src/app/api/               auth endpoints, payment webhooks, search suggestions, scheduled job
src/lib/commerce/          cart, quote (pricing, shipping, arrival per package), orders, seller queries
src/lib/payments/          provider adapters: practice, Wompi, Mercado Pago
src/lib/reader/            saved lists, alerts, reviews, marginalia, stamps, receipts, recommendations
src/lib/admin/             admin guard, dashboard, promotions, special days, moderation, payouts, sellers
src/lib/support/           reader assistant: rules, help topics, and the optional model with its adapters in ai/
src/lib/email/             outbox and English/Spanish templates
src/components/            UI primitives, book covers and buy box, catalog, reader tools, layout
src/db/schema/             data model (auth, catalog, marketplace, commerce)
drizzle/                   SQL migrations, including the append-only and double-entry triggers
messages/                  en.json, es.json
tests/                     unit (Vitest) and end to end (Playwright with axe)
docs/                      deployment guide, engineering review and screenshots
```

## Sample catalog and cover art

The seed loads 22 public-domain classics (The Republic, The Odyssey, Don Quijote, María and others) with their real authors and translators; imprints, sellers and readers are made up. Cover art comes from public-domain paintings, prints and photographs on Wikimedia Commons and in the open-access collections of the Metropolitan Museum of Art and the Art Institute of Chicago. `node scripts/covers/fetch.mjs` keeps an image only if its source marks it public domain or CC0, crops it to 600×900, and records the credit in `public/covers/credits.json`, which the book page shows under the cover. `npx tsx scripts/cover-thumbs.ts` then makes the smaller versions the catalog grid loads.

## Roadmap

- Live payments with Wompi and Mercado Pago (the adapters and webhooks are built; they need production keys).
- Email verification at sign-up now that email delivery is set up. Until then, anyone can open an account with an address that isn't theirs.
- Seller self-sign-up and onboarding (sellers are added by an admin for now).
- A custom domain with a verified sending address.

## License

Copyright © 2026 Bryan. **All rights reserved.** The code is public so it can be read and reviewed, but it may not be copied, reused or deployed without written permission. See [LICENSE](LICENSE). Cover art is public domain or CC0, as credited in `public/covers/credits.json`.
