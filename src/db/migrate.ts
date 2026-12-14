import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { sql } from "drizzle-orm";
import type { Db } from "./client";
import { rowsOf } from "./rows";

/** Applies drizzle/*.sql files in order, tracking them in _migrations. */
export async function migrate(db: Db, dir = path.join(process.cwd(), "drizzle")): Promise<void> {
  await db.execute(sql`create table if not exists _migrations (name text primary key)`);
  const done = new Set(rowsOf<{ name: string }>(await db.execute(sql`select name from _migrations`)).map((r) => r.name));
  const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
  for (const f of files) {
    if (done.has(f)) continue;
    const statements = readFileSync(path.join(dir, f), "utf8").split("--> statement-breakpoint");
    for (const s of statements) if (s.trim()) await db.execute(sql.raw(s));
    await db.execute(sql`insert into _migrations (name) values (${f})`);
  }
}
