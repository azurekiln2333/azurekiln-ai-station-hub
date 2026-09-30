import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import bcrypt from "bcryptjs";
import mysql from "mysql2/promise";
import { boards } from "./seed-data/boards.js";
import { directoryEntries, stations } from "./seed-data/stations.js";
import { baseConfig, dbName } from "./db.js";
import { stationColumns, stationRowValues } from "./stationRow.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function main() {
  const connection = await mysql.createConnection({
    ...baseConfig(false),
    multipleStatements: true
  });

  const schema = await fs.readFile(path.join(__dirname, "schema.sql"), "utf8");
  await connection.query(schema.replaceAll("`azurekiln_ai_hub`", `\`${dbName}\``));
  await connection.changeUser({ database: dbName });

  const [modelLinkColumns] = await connection.query("SHOW COLUMNS FROM stations LIKE 'model_links'");
  if (!modelLinkColumns.length) {
    await connection.query("ALTER TABLE stations ADD COLUMN model_links JSON NULL AFTER models");
  }

  const [boardSlugColumns] = await connection.query("SHOW COLUMNS FROM stations LIKE 'board_slug'");
  if (!boardSlugColumns.length) {
    await connection.query("ALTER TABLE stations ADD COLUMN board_slug VARCHAR(60) NOT NULL DEFAULT 'relay' AFTER cdk_url");
  }
  await upsertBoards(connection);
  await ensureBoardForeignKey(connection);

  const adminEmail = process.env.ADMIN_EMAIL || "admin@azurekiln.ai";
  const adminPassword = process.env.ADMIN_PASSWORD || "admin123456";
  const demoEmail = process.env.DEMO_EMAIL || "demo@azurekiln.ai";
  const demoPassword = process.env.DEMO_PASSWORD || "demo123456";

  await upsertUser(connection, "管理员", adminEmail, adminPassword, "admin");
  await upsertUser(connection, "Demo User", demoEmail, demoPassword, "user");

  const placeholders = stationColumns.map(() => "?").join(", ");
  const updates = stationColumns
    .filter((column) => column !== "id")
    .map((column) => `${column} = VALUES(${column})`)
    .join(", ");
  for (const [index, station] of [...stations, ...directoryEntries].entries()) {
    await connection.execute(
      `INSERT INTO stations (${stationColumns.join(", ")}) VALUES (${placeholders})
      ON DUPLICATE KEY UPDATE ${updates}`,
      stationRowValues(station, index)
    );
  }

  await connection.end();
  console.log(`Seeded MySQL database "${dbName}"`);
  console.log(`Admin login: ${adminEmail} / ${adminPassword}`);
  console.log(`Demo login: ${demoEmail} / ${demoPassword}`);
}

async function upsertBoards(connection) {
  for (const [index, board] of boards.entries()) {
    await connection.execute(
      `INSERT INTO boards (slug, name, description, icon, kind, sort_order, enabled)
       VALUES (?, ?, ?, ?, ?, ?, 1)
       ON DUPLICATE KEY UPDATE
         name = VALUES(name), description = VALUES(description), icon = VALUES(icon), kind = VALUES(kind)`,
      [board.slug, board.name, board.description || "", board.icon || "LayoutGrid", board.kind || "directory", board.sortOrder || (index + 1) * 10]
    );
  }
}

async function ensureBoardForeignKey(connection) {
  const [constraints] = await connection.query(
    `SELECT CONSTRAINT_NAME
     FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
     WHERE CONSTRAINT_SCHEMA = ?
       AND TABLE_NAME = 'stations'
       AND CONSTRAINT_NAME = 'stations_board_fk'`,
    [dbName]
  );
  if (constraints.length) return;
  await connection.query(
    `ALTER TABLE stations
     ADD CONSTRAINT stations_board_fk
     FOREIGN KEY (board_slug) REFERENCES boards (slug)
     ON DELETE RESTRICT ON UPDATE CASCADE`
  );
}

async function upsertUser(connection, name, email, password, role) {
  const hash = await bcrypt.hash(password, 10);
  await connection.execute(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE name = VALUES(name), password_hash = VALUES(password_hash), role = VALUES(role)`,
    [name, email, hash, role]
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
