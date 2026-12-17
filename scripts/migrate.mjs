import nextEnv from "@next/env";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

nextEnv.loadEnvConfig(process.cwd());

const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) {
  console.error("Set DATABASE_URL or DATABASE_URL_UNPOOLED before running migrations.");
  process.exitCode = 1;
} else {
  const client = postgres(url, { max: 1, idle_timeout: 0, max_lifetime: null, connect_timeout: 10, prepare: false });
  try {
    // A session lock serializes migrations when two release builds overlap.
    await client`select pg_advisory_lock(473846355, 189368735)`;
    await migrate(drizzle(client), { migrationsFolder: "drizzle" });
    console.log("Database migrations are up to date.");
  } catch (error) {
    const code = error && typeof error === "object" && "code" in error ? error.code : undefined;
    console.error("Database migration failed.", typeof code === "string" ? `Code: ${code}` : "");
    process.exitCode = 1;
  } finally {
    await client.end();
  }
}
