/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("node:fs/promises");
const path = require("node:path");
const { Pool } = require("pg");

async function main() {
  const pool = new Pool({
    host: process.env.DB_HOST || "127.0.0.1",
    port: Number(process.env.DB_PORT || 5432),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    ssl:
      process.env.PGSSLMODE === "require" || process.env.PGSSLMODE === "verify-full"
        ? { rejectUnauthorized: false }
        : undefined,
  });

  try {
    const migrationPath = path.join(process.cwd(), "migrations", "001_initial_postgres.sql");
    const sql = await fs.readFile(migrationPath, "utf8");
    await pool.query(sql);
    console.log("PostgreSQL migration applied.");
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error("PostgreSQL migration failed:", error);
  process.exitCode = 1;
});
