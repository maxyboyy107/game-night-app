import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import pg from "pg";

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL must be set before applying database migrations.");
}

const migrationName = "0001_game_nights";
const migrationPath = fileURLToPath(new URL(`./drizzle/${migrationName}.sql`, import.meta.url));
const migrationSql = await readFile(migrationPath, "utf8");
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const client = await pool.connect();

try {
  await client.query("BEGIN");
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `);
  const { rows } = await client.query("SELECT name FROM schema_migrations WHERE name = $1", [migrationName]);
  if (rows.length) {
    await client.query("COMMIT");
    console.log(`Migration ${migrationName} is already applied.`);
  } else {
    await client.query(migrationSql);
    await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [migrationName]);
    await client.query("COMMIT");
    console.log(`Applied migration ${migrationName}.`);
  }
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  client.release();
  await pool.end();
}
