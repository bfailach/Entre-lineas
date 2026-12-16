import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");

// Reuse one pool across hot reloads in development.
const globalForDb = globalThis as unknown as { pg?: ReturnType<typeof postgres> };
const client =
  globalForDb.pg ??
  postgres(url, {
    // An empty DATABASE_POOL_MAX (as in .env.example) means the default, not 0.
    max: Number(process.env.DATABASE_POOL_MAX) || 10,
    idle_timeout: 20,
    prepare: process.env.DATABASE_PREPARE !== "false", // set false behind a transaction pooler
  });
if (process.env.NODE_ENV !== "production") globalForDb.pg = client;

export const db = drizzle(client, { schema, casing: undefined });
export type DB = typeof db;
