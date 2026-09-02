import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import bcrypt from "bcryptjs";
import mysql from "mysql2/promise";
import { boards } from "./seed-data/boards.js";
import { directoryEntries, stations } from "./seed-data/stations.js";
import { baseConfig, dbName } from "./db.js";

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

  for (const [index, station] of [...stations, ...directoryEntries].entries()) {
    await connection.execute(
      `INSERT INTO stations (
        id, name, tagline, description, url, api_endpoint, cdk_url, board_slug, category, tags, models, model_links, region,
        latency, uptime, status, security, pricing, launch_label, icon, icon_url, accent,
        featured, sort_order, click_count, supports_checkin, checkin_quota, score, api_shape, use_cases, docs
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        name = VALUES(name), tagline = VALUES(tagline), description = VALUES(description),
        url = VALUES(url), api_endpoint = VALUES(api_endpoint), cdk_url = VALUES(cdk_url), board_slug = VALUES(board_slug), category = VALUES(category), tags = VALUES(tags),
        models = VALUES(models), model_links = VALUES(model_links), region = VALUES(region), latency = VALUES(latency),
        uptime = VALUES(uptime), status = VALUES(status), security = VALUES(security),
        pricing = VALUES(pricing), launch_label = VALUES(launch_label), icon = VALUES(icon), icon_url = VALUES(icon_url),
        accent = VALUES(accent), featured = VALUES(featured), sort_order = VALUES(sort_order),
        click_count = VALUES(click_count), supports_checkin = VALUES(supports_checkin), checkin_quota = VALUES(checkin_quota), score = VALUES(score),
        api_shape = VALUES(api_shape), use_cases = VALUES(use_cases), docs = VALUES(docs)`,
      [
        station.id,
        station.name,
        station.tagline,
        station.description,
        station.url,
        station.apiEndpoint || station.url,
        station.cdkUrl || "",
        station.boardSlug || "relay",
        station.category,
        JSON.stringify(station.tags),
        JSON.stringify(station.models),
        JSON.stringify(station.modelLinks || []),
        station.region,
        station.latency,
        station.uptime || "99.9%",
        station.status,
        JSON.stringify(station.security),
        station.pricing,
        station.launchLabel,
        station.icon,
        station.iconUrl || "",
        station.accent,
        station.featured ? 1 : 0,
        station.sortOrder || (index + 1) * 10,
        station.clickCount || 0,
        station.supportsCheckin ? 1 : 0,
        station.checkinQuota || "",
        station.score,
        station.apiShape,
        JSON.stringify(station.useCases),
        station.docs
      ]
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
