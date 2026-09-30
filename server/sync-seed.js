// 把种子数据安全地同步到已有数据库：只新增缺失的板块和站点，不覆盖已有站点、点击量和用户账号。
// 默认只预览，加 --apply 才写入；加 --fix-boards 会把种子里已有站点的板块归属改成种子定义的板块。
import mysql from "mysql2/promise";
import { baseConfig, dbName } from "./db.js";
import { boards } from "./seed-data/boards.js";
import { directoryEntries, stations } from "./seed-data/stations.js";
import { stationColumns, stationRowValues } from "./stationRow.js";

const apply = process.argv.includes("--apply");
const fixBoards = process.argv.includes("--fix-boards");

async function main() {
  const connection = await mysql.createConnection(baseConfig(true));
  try {
    const [boardSlugColumns] = await connection.query("SHOW COLUMNS FROM stations LIKE 'board_slug'");
    if (!boardSlugColumns.length) {
      throw new Error("stations 表缺少 board_slug 列，请先用新代码启动一次后端完成表结构升级，再运行本脚本");
    }

    const plan = await buildPlan(connection);
    printPlan(plan);

    if (!apply) {
      console.log("\n当前为预览模式，没有写入任何数据。确认无误后加 --apply 执行。");
      return;
    }
    if (!plan.boards.length && !plan.stations.length && !plan.boardFixes.length) {
      console.log("\n数据库已是最新，无需写入。");
      return;
    }

    await connection.beginTransaction();
    try {
      await writePlan(connection, plan);
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    }
    console.log(`\n已写入数据库 "${dbName}"。`);
  } finally {
    await connection.end();
  }
}

async function buildPlan(connection) {
  const [boardRows] = await connection.query("SELECT slug FROM boards");
  const [stationRows] = await connection.query("SELECT id, name, url, board_slug FROM stations");
  const existingBoards = new Set(boardRows.map((row) => row.slug));
  const existingById = new Map(stationRows.map((row) => [row.id, row]));
  const existingByUrl = new Map(stationRows.map((row) => [normalizeUrl(row.url), row]));
  const seedStations = [...stations, ...directoryEntries];
  const seedIds = new Set(seedStations.map((station) => station.id));

  const plan = { boards: [], stations: [], urlDuplicates: [], boardMismatches: [], boardFixes: [], unknown: [] };

  plan.boards = boards
    .map((board, index) => ({ ...board, sortOrder: board.sortOrder || (index + 1) * 10 }))
    .filter((board) => !existingBoards.has(board.slug));

  for (const [index, station] of seedStations.entries()) {
    const seedBoard = station.boardSlug || "relay";
    const existing = existingById.get(station.id);
    if (existing) {
      if (existing.board_slug !== seedBoard) {
        plan.boardMismatches.push({ id: station.id, name: existing.name, from: existing.board_slug, to: seedBoard });
      }
      continue;
    }
    // 管理员可能已经用别的 id 手动添加过同一个网址，这种情况不重复插入
    const sameUrl = existingByUrl.get(normalizeUrl(station.url));
    if (sameUrl) {
      plan.urlDuplicates.push({ id: station.id, name: station.name, existingId: sameUrl.id, existingBoard: sameUrl.board_slug });
      continue;
    }
    plan.stations.push({ station, index });
  }

  if (fixBoards) plan.boardFixes = plan.boardMismatches;
  plan.unknown = stationRows.filter((row) => !seedIds.has(row.id));
  return plan;
}

async function writePlan(connection, plan) {
  for (const board of plan.boards) {
    await connection.execute(
      `INSERT INTO boards (slug, name, description, icon, kind, sort_order, enabled) VALUES (?, ?, ?, ?, ?, ?, 1)`,
      [board.slug, board.name, board.description || "", board.icon || "LayoutGrid", board.kind || "directory", board.sortOrder]
    );
  }

  const placeholders = stationColumns.map(() => "?").join(", ");
  for (const { station, index } of plan.stations) {
    const values = stationRowValues(station, index);
    values[stationColumns.indexOf("click_count")] = 0;
    // INSERT IGNORE：并发或重复运行时已存在的行保持不动
    await connection.execute(`INSERT IGNORE INTO stations (${stationColumns.join(", ")}) VALUES (${placeholders})`, values);
  }

  for (const fix of plan.boardFixes) {
    await connection.execute("UPDATE stations SET board_slug = ? WHERE id = ?", [fix.to, fix.id]);
  }
}

function printPlan(plan) {
  console.log(`数据库：${dbName}${apply ? "（写入模式）" : "（预览模式）"}\n`);
  printList("新增板块", plan.boards, (board) => `${board.slug}  ${board.name}`);
  printList("新增站点", plan.stations, ({ station }) => `${station.id}  ${station.name}  → ${station.boardSlug || "relay"}`);
  printList(
    "跳过（同网址已存在，id 不同）",
    plan.urlDuplicates,
    (item) => `${item.name}：种子 id ${item.id}，库里已有 ${item.existingId}（板块 ${item.existingBoard}）`
  );
  printList(
    fixBoards ? "修正板块归属" : "板块归属与种子不一致（加 --fix-boards 修正，或在后台手动调整）",
    plan.boardMismatches,
    (item) => `${item.id}  ${item.name}：${item.from} → ${item.to}`
  );
  printList("库里有、种子里没有的站点（保持不动，可在后台确认板块）", plan.unknown, (row) => `${row.id}  ${row.name}  [${row.board_slug}]`);
}

function printList(title, items, format) {
  console.log(`${title}：${items.length}`);
  for (const item of items) console.log(`  - ${format(item)}`);
}

function normalizeUrl(url = "") {
  return String(url).trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/+$/, "");
}

main().catch((error) => {
  console.error(error.message || error);
  process.exit(1);
});
