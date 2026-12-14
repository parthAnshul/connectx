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
    const postgres = require("postgres");
    cached = drizzlePg(postgres(url, { prepare: false }), { schema }) as unknown as Db;
  } else {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { PGlite } = require("@electric-sql/pglite");
    cached = drizzleLite(new PGlite("./.pglite"), { schema }) as unknown as Db;
  }
  return cached;
}
