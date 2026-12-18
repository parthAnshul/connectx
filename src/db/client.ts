import { drizzle as drizzlePg } from "drizzle-orm/postgres-js";
import { drizzle as drizzleLite } from "drizzle-orm/pglite";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

let cached: Db | null = null;

/** Production: postgres-js over DATABASE_URL. Local dev: file-backed PGlite in ./.pglite. */
export function getDb(): Db {
  if (cached) return cached;
  const url = process.env.DATABASE_URL;
  if (url) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const pgMod = require("postgres");
    const postgres = typeof pgMod === "function" ? pgMod : pgMod.default;
    cached = drizzlePg(postgres(url, { prepare: false, max: 1, idle_timeout: 20 }), { schema }) as unknown as Db;
  } else {
    if (process.env.NODE_ENV === "production") {
      throw new Error("DATABASE_URL is not set. Add your Supabase connection string in the hosting settings.");
    }
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { PGlite } = require("@electric-sql/pglite");
    cached = drizzleLite(new PGlite("./.pglite"), { schema }) as unknown as Db;
  }
  return cached;
}
