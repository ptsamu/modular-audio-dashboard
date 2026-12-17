import "server-only";

import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

function connect(url: string) {
  return drizzle(postgres(url, { max: 5, prepare: false }), { schema });
}

type Database = ReturnType<typeof connect>;
export type DatabaseTransaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

const cache = globalThis as typeof globalThis & { modularDatabase?: Database };

export function getDatabase(): Database {
  if (!cache.modularDatabase) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is required to connect to Postgres.");
    cache.modularDatabase = connect(url);
  }

  return cache.modularDatabase;
}
