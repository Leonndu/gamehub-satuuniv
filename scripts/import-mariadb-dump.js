/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("node:fs/promises");
const path = require("node:path");
const { Pool } = require("pg");

function splitTopLevel(value, separator = ",") {
  const parts = [];
  let start = 0;
  let depth = 0;
  let quote = false;

  for (let index = 0; index < value.length; index += 1) {
    const char = value[index];
    if (char === "'" && value[index - 1] !== "\\") {
      if (quote && value[index + 1] === "'") {
        index += 1;
      } else {
        quote = !quote;
      }
    } else if (!quote && char === "(") {
      depth += 1;
    } else if (!quote && char === ")") {
      depth -= 1;
    } else if (!quote && char === separator && depth === 0) {
      parts.push(value.slice(start, index).trim());
      start = index + 1;
    }
  }

  parts.push(value.slice(start).trim());
  return parts;
}

function decodeValue(value) {
  const trimmed = value.trim();
  if (/^NULL$/i.test(trimmed)) return null;
  if (/^-?\d+(?:\.\d+)?$/.test(trimmed)) return Number(trimmed);
  if (trimmed.startsWith("'") && trimmed.endsWith("'")) {
    return trimmed.slice(1, -1).replace(/''/g, "'").replace(/\\'/g, "'");
  }
  return trimmed;
}

function splitRows(valuesBlock) {
  const rows = [];
  let start = 0;
  let depth = 0;
  let quote = false;

  for (let index = 0; index < valuesBlock.length; index += 1) {
    const char = valuesBlock[index];
    if (char === "'" && valuesBlock[index - 1] !== "\\") {
      if (quote && valuesBlock[index + 1] === "'") {
        index += 1;
      } else {
        quote = !quote;
      }
    } else if (!quote && char === "(") {
      depth += 1;
    } else if (!quote && char === ")") {
      depth -= 1;
    } else if (!quote && depth === 0 && char === ",") {
      rows.push(valuesBlock.slice(start, index).trim());
      start = index + 1;
    }
  }

  rows.push(valuesBlock.slice(start).trim());
  return rows;
}

function extractInsertRows(sql, tableName) {
  const escapedTable = tableName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const statementPattern = new RegExp(
    "INSERT\\s+INTO\\s+`?" + escapedTable + "`?\\s*\\(([^)]+)\\)\\s+VALUES\\s*([\\s\\S]*?);",
    "gi",
  );
  const rows = [];
  let match;

  while ((match = statementPattern.exec(sql)) !== null) {
    const columns = splitTopLevel(match[1]).map((column) => column.replace(/[`"]+/g, "").trim());
    const valuesBlock = match[2].trim();
    for (const row of splitRows(valuesBlock)) {
      const cleaned = row.trim().replace(/^\(/, "").replace(/\)$/, "");
      if (!cleaned) continue;
      rows.push({
        columns,
        values: splitTopLevel(cleaned).map(decodeValue),
      });
    }
  }

  return rows;
}

async function main() {
  if (!process.env.DB_HOST || !process.env.DB_NAME) {
    throw new Error("DB_HOST and DB_NAME are required.");
  }

  const dumpPath = path.join(process.cwd(), "satu_gamehub.sql");
  const sql = await fs.readFile(dumpPath, "utf8");
  const pool = new Pool({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 5432),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    ssl:
      process.env.PGSSLMODE === "require" || process.env.PGSSLMODE === "verify-full"
        ? { rejectUnauthorized: false }
        : undefined,
  });

  const tableOrder = [
    "users",
    "works",
    "sessions",
    "work_images",
    "work_creators",
    "work_guides",
    "work_comments",
    "work_likes",
  ];

  try {
    await pool.query("BEGIN");
    await pool.query("TRUNCATE TABLE work_likes, work_comments, work_guides, work_creators, work_images, sessions, works, users RESTART IDENTITY CASCADE");

    for (const tableName of tableOrder) {
      const rows = extractInsertRows(sql, tableName);
      for (const row of rows) {
        const quotedColumns = row.columns.map((column) => `"${column}"`).join(", ");
        const placeholders = row.values.map((_, index) => `$${index + 1}`).join(", ");
        await pool.query(
          `INSERT INTO "${tableName}" (${quotedColumns}) VALUES (${placeholders})`,
          row.values,
        );
      }
      console.log(`Imported ${rows.length} rows into ${tableName}.`);
    }

    for (const tableName of tableOrder) {
      await pool.query(`
        SELECT setval(
          pg_get_serial_sequence('${tableName}', 'id'),
          GREATEST(COALESCE((SELECT MAX(id) FROM ${tableName}), 0), 1),
          EXISTS (SELECT 1 FROM ${tableName} LIMIT 1)
        )
      `);
    }

    await pool.query("COMMIT");
    console.log("MariaDB dump import completed in PostgreSQL.");
  } catch (error) {
    await pool.query("ROLLBACK");
    throw error;
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error("PostgreSQL dump import failed:", error);
  process.exitCode = 1;
});
