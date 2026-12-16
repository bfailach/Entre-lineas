/**
 * Runs before `next build` on Vercel (see "vercel-build" in package.json).
 *
 * 1. Applies the SQL migrations in drizzle/ to the database. It uses the direct
 *    connection (DATABASE_URL_UNPOOLED, which Neon's Vercel integration sets)
 *    when there is one, since the pooled one is meant for the app.
 * 2. When SEED_DEMO_DATA=true and the catalog is still empty, loads the sample
 *    books once. It never seeds a database that already has books, so leaving
 *    the flag on cannot wipe real data; turn it off once the shop is real.
 */
import { spawnSync } from "node:child_process";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) {
  console.error("deploy-db: DATABASE_URL is not set. Add the database to the Vercel project first.");
  process.exit(1);
}

async function main(url: string) {
  const client = postgres(url, { max: 1, onnotice: () => {} });
  try {
    await migrate(drizzle(client), { migrationsFolder: "drizzle" });
    console.info("deploy-db: migrations applied");

    if (process.env.SEED_DEMO_DATA === "true") {
      const [{ n }] = await client<{ n: number }[]>`SELECT count(*)::int AS n FROM editions`;
      if (n > 0) {
        console.info(`deploy-db: catalog already has ${n} editions, not seeding`);
      } else {
        console.info("deploy-db: empty catalog, loading the sample books");
        // The seed script refuses NODE_ENV=production; this is the one approved
        // path past that guard, and only into an empty catalog.
        const env = { ...process.env, DATABASE_URL: url, NODE_ENV: "development" as const };
        const run = spawnSync("npx", ["tsx", "scripts/seed.ts"], { stdio: "inherit", env });
        if (run.status !== 0) throw new Error(`seed failed with status ${run.status}`);
      }
    }
  } finally {
    await client.end();
  }
}

main(url).catch((err) => {
  console.error("deploy-db:", err);
  process.exit(1);
});
