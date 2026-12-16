import { defineConfig } from "drizzle-kit";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

function readApiDatabaseUrl() {
  const currentDir = dirname(fileURLToPath(import.meta.url));
  const envPath = join(currentDir, "../../apps/api/.env");
  if (!existsSync(envPath)) return undefined;
  const match = readFileSync(envPath, "utf8").match(/^DATABASE_URL=(.*)$/m);
  return match?.[1]?.trim().replace(/^['"]|['"]$/g, "");
}

const migrationDatabaseUrl = process.env.MIGRATION_DATABASE_URL;
const databaseUrl = process.env.DRIZZLE_REQUIRE_MIGRATION_DATABASE_URL === "1"
  ? migrationDatabaseUrl
  : process.env.DATABASE_URL ?? migrationDatabaseUrl ?? readApiDatabaseUrl();

if (process.env.DRIZZLE_REQUIRE_MIGRATION_DATABASE_URL === "1" && !migrationDatabaseUrl) {
  throw new Error("MIGRATION_DATABASE_URL is required for database migration commands.");
}

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/schema/index.ts",
  out: "./drizzle",
  dbCredentials: {
    url: databaseUrl ?? "postgres://postgres:postgres@localhost:5432/platform",
  },
  migrations: {
    table: "__drizzle_product_migrations",
    schema: "public",
  },
  strict: true,
  verbose: true,
});
