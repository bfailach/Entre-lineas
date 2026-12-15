# Entre líneas

An online book marketplace for Colombia: new and used books from bookshops, publishers and readers, in English and Spanish. Used copies can carry **marginalia**, the notes earlier readers left, which travel with the copy.

This is the **phase 1 foundation**: data model, sign-in, design system, catalog and book page.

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

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` / `build` / `start` | Next.js |
| `npm run db:generate` | New migration from schema changes in `src/db/schema` |
| `npm run db:migrate` | Apply migrations |
| `npm run db:seed` | Reset and load demo data (refuses to run with `NODE_ENV=production`) |
| `npm test` | Unit tests, plus database integrity tests when `DATABASE_URL` is set |
| `npm run test:e2e` | Playwright against a production build (`npm run build` first) |
| `npm run typecheck` / `lint` | TypeScript and ESLint |

## Where things live

```
src/app/[locale]/          pages: home, books (catalog), books/[slug], authors, publishers, sign-in, account
src/app/api/auth/          Better Auth endpoints
src/components/ui/         Button, Tag, Stamp, fields (design system primitives)
src/components/book/       Cover, FlipCover, BackCover, OfferPicker (buy box)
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
- Strict security headers and a CSP (`next.config.ts`). Card data never touches our servers (hosted payment fields in phase 2).
- Field-level AES-256-GCM encryption helper for addresses, phones and tax IDs (`src/lib/crypto.ts`).
- Ledger and audit log are append-only at the database level.
- All catalog filters are parsed and whitelisted (`src/lib/catalog/params.ts`) before reaching SQL, and SQL is parameterized.
