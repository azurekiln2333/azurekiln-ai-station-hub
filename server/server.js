import "./env.js";
import bcrypt from "bcryptjs";
import cors from "cors";
import express from "express";
import jwt from "jsonwebtoken";
import { escape as escapeSqlValue } from "mysql2";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pool, query } from "./db.js";
import { boards as defaultBoards } from "./seed-data/boards.js";
import {
  decryptBackup,
  encryptBackup,
  fullBackupFormat,
  fullBackupVersion,
  validateBackupPassphrase
} from "./encryptedBackup.js";
import { getProbeState, runStationCheck, runStationChecks, startProbeScheduler } from "./statusProbe.js";

const app = express();
const port = Number(process.env.PORT || 13569);
const jwtSecret = process.env.JWT_SECRET || "dev-secret";
const clientOrigin = process.env.CLIENT_ORIGIN || "http://localhost:5173";
const oauthIssuerUrl = trimTrailingSlash(process.env.OAUTH_ISSUER_URL || "http://localhost:3146");
const oauthClientId = process.env.OAUTH_CLIENT_ID || "";
const oauthClientSecret = process.env.OAUTH_CLIENT_SECRET || "";
const oauthRedirectUri = process.env.OAUTH_REDIRECT_URI || `${clientOrigin}/oauth/callback`;
const oauthScope = process.env.OAUTH_SCOPE || "openid profile email";
const backupFormat = "azurekiln-ai-hub-backup";
const backupVersion = 1;
const maxBackupStations = 1000;
const maxBackupBoards = 200;
const boardKinds = ["relay", "directory"];

app.use(
  cors({
    origin: clientOrigin,
    credentials: true
  })
);
app.use(express.json({ limit: "5mb" }));

app.get("/api/health", async (_req, res) => {
  try {
    await query("SELECT 1 AS ok");
    res.json({ ok: true, database: "mysql" });
  } catch (error) {
    res.status(503).json({ ok: false, error: error.message });
  }
});

app.get("/api/boards", async (_req, res) => {
  const rows = await query(boardListSql(false));
  res.json({ boards: rows.map(toBoard) });
});

app.get("/api/admin/boards", requireAdmin, async (_req, res) => {
  const rows = await query(boardListSql(true));
  res.json({ boards: rows.map(toBoard) });
});

app.post("/api/admin/boards", requireAdmin, async (req, res) => {
  const board = normalizeBoard(req.body);
  const existing = await query("SELECT slug FROM boards WHERE slug = :slug LIMIT 1", { slug: board.slug });
  if (existing[0]) {
    res.status(409).json({ error: "板块标识已存在" });
    return;
  }
  await query(
    `INSERT INTO boards (slug, name, description, icon, kind, sort_order, enabled)
     VALUES (:slug, :name, :description, :icon, :kind, :sortOrder, :enabled)`,
    { ...board, enabled: board.enabled ? 1 : 0 }
  );
  res.status(201).json({ board });
});

app.put("/api/admin/boards/:slug", requireAdmin, async (req, res) => {
  const board = normalizeBoard({ ...req.body, slug: req.params.slug });
  const existing = await query("SELECT slug FROM boards WHERE slug = :slug LIMIT 1", { slug: board.slug });
  if (!existing[0]) {
    res.status(404).json({ error: "板块不存在" });
    return;
  }
  await query(
    `UPDATE boards
     SET name = :name, description = :description, icon = :icon, kind = :kind, sort_order = :sortOrder, enabled = :enabled
     WHERE slug = :slug`,
    { ...board, enabled: board.enabled ? 1 : 0 }
  );
  res.json({ board });
});

app.delete("/api/admin/boards/:slug", requireAdmin, async (req, res) => {
  const slug = String(req.params.slug || "").trim();
  if (slug === "relay") {
    res.status(400).json({ error: "默认板块不能删除" });
    return;
  }
  const countRows = await query("SELECT COUNT(*) AS count FROM stations WHERE board_slug = :slug", { slug });
  const count = Number(countRows[0]?.count || 0);
  if (count > 0) {
    res.status(400).json({ error: `该板块下还有 ${count} 个站点，请先移动或删除` });
    return;
  }
  await query("DELETE FROM boards WHERE slug = :slug", { slug });
  res.json({ ok: true });
});

app.post("/api/auth/login", async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    res.status(400).json({ error: "邮箱和密码不能为空" });
    return;
  }

  const users = await query("SELECT * FROM users WHERE email = :email LIMIT 1", { email });
  const user = users[0];
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    res.status(401).json({ error: "账号或密码错误" });
    return;
  }

  res.json({
    token: signUser(user),
    user: publicUser(user)
  });
});

app.post("/api/auth/register", async (req, res) => {
  const name = String(req.body?.name || "").trim();
  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = String(req.body?.password || "");

  if (!name || !email.includes("@") || password.length < 6) {
    res.status(400).json({ error: "请填写昵称、有效邮箱，密码至少 6 位" });
    return;
  }
  if (name.length > 60 || email.length > 180) {
    res.status(400).json({ error: "昵称或邮箱过长" });
    return;
  }

  const existing = await query("SELECT id FROM users WHERE email = :email LIMIT 1", { email });
  if (existing[0]) {
    res.status(409).json({ error: "该邮箱已注册，请直接登录" });
    return;
  }

  const passwordHash = await bcrypt.hash(password, 10);
  await query(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES (:name, :email, :passwordHash, 'user')`,
    { name, email, passwordHash }
  );

  const created = await query("SELECT * FROM users WHERE email = :email LIMIT 1", { email });
  res.status(201).json({
    token: signUser(created[0]),
    user: publicUser(created[0])
  });
});

app.post("/api/auth/oauth/authorize-url", (req, res) => {
  if (!isOauthConfigured()) {
    res.status(400).json({ error: "OAuth 登录尚未配置" });
    return;
  }

  const state = String(req.body?.state || "").trim();
  const codeChallenge = String(req.body?.codeChallenge || req.body?.code_challenge || "").trim();
  if (!state || !codeChallenge) {
    res.status(400).json({ error: "OAuth state 和 code challenge 不能为空" });
    return;
  }

  const url = new URL(`${oauthIssuerUrl}/oauth2/authorize`);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", oauthClientId);
  url.searchParams.set("redirect_uri", oauthRedirectUri);
  url.searchParams.set("scope", oauthScope);
  url.searchParams.set("state", state);
  url.searchParams.set("code_challenge", codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  res.json({ url: url.toString() });
});

app.post("/api/auth/oauth/callback", async (req, res) => {
  if (!isOauthConfigured()) {
    res.status(400).json({ error: "OAuth 登录尚未配置" });
    return;
  }

  const code = String(req.body?.code || "").trim();
  const codeVerifier = String(req.body?.codeVerifier || req.body?.code_verifier || "").trim();
  if (!code || !codeVerifier) {
    res.status(400).json({ error: "OAuth 授权码或 code verifier 不能为空" });
    return;
  }

  const tokenData = await exchangeOAuthCode(code, codeVerifier);
  const profile = await fetchOAuthProfile(tokenData.access_token);
  const user = await findOrCreateOAuthUser(profile);

  res.json({
    token: signUser(user),
    user: publicUser(user)
  });
});

app.get("/api/auth/me", requireAuth, (req, res) => {
  res.json({ user: req.user });
});

app.get("/api/stations", async (_req, res) => {
  const rows = await query(
    `SELECT s.*, b.kind AS board_kind, b.name AS board_name,
       (SELECT COUNT(*) FROM votes v WHERE v.station_id = s.id) AS vote_count
     FROM stations s
     LEFT JOIN boards b ON b.slug = s.board_slug
     ORDER BY s.sort_order ASC, s.featured DESC, s.score DESC, s.name ASC`
  );
  res.json({ stations: rows.map(toStation) });
});

app.get("/api/stations/status", async (_req, res) => {
  const rows = await query(
    `SELECT id, latency, status, last_checked_at, status_error
     FROM stations
     ORDER BY id ASC`
  );
  res.json({
    probe: getProbeState(),
    statuses: rows.map(toStationStatus)
  });
});

app.post("/api/stations/check", async (_req, res) => {
  const probe = await runStationChecks(query);
  const rows = await query(
    `SELECT id, latency, status, last_checked_at, status_error
     FROM stations
     ORDER BY id ASC`
  );
  res.json({
    probe,
    statuses: rows.map(toStationStatus)
  });
});

app.post("/api/admin/stations/check", requireAdmin, async (_req, res) => {
  const probe = await runStationChecks(query);
  const rows = await query(
    `SELECT id, latency, status, last_checked_at, status_error
     FROM stations
     ORDER BY id ASC`
  );
  res.json({
    probe,
    statuses: rows.map(toStationStatus)
  });
});

app.post("/api/stations/:id/check", async (req, res) => {
  const result = await runStationCheck(query, req.params.id);
  if (!result) {
    res.status(404).json({ error: "中转站不存在" });
    return;
  }
  const rows = await query(
    `SELECT id, latency, status, last_checked_at, status_error
     FROM stations
     WHERE id = :id
     LIMIT 1`,
    { id: req.params.id }
  );
  res.json({ status: toStationStatus(rows[0]) });
});

app.post("/api/stations/:id/click", async (req, res) => {
  await query("UPDATE stations SET click_count = click_count + 1 WHERE id = :id", { id: req.params.id });
  const rows = await query("SELECT id, click_count FROM stations WHERE id = :id LIMIT 1", { id: req.params.id });
  if (!rows[0]) {
    res.status(404).json({ error: "中转站不存在" });
    return;
  }
  res.json({ id: rows[0].id, clickCount: Number(rows[0].click_count || 0) });
});

app.get("/api/stations/:id", async (req, res) => {
  const rows = await query(
    `SELECT s.*, b.kind AS board_kind, b.name AS board_name,
       (SELECT COUNT(*) FROM votes v WHERE v.station_id = s.id) AS vote_count
     FROM stations s
     LEFT JOIN boards b ON b.slug = s.board_slug
     WHERE s.id = :id
     LIMIT 1`,
    { id: req.params.id }
  );
  if (!rows[0]) {
    res.status(404).json({ error: "中转站不存在" });
    return;
  }
  res.json({ station: toStation(rows[0]) });
});

app.get("/api/favorites", requireAuth, async (req, res) => {
  const rows = await query(
    `SELECT s.*, b.kind AS board_kind, b.name AS board_name,
       (SELECT COUNT(*) FROM votes v WHERE v.station_id = s.id) AS vote_count
     FROM favorites f
     JOIN stations s ON s.id = f.station_id
     LEFT JOIN boards b ON b.slug = s.board_slug
     WHERE f.user_id = :userId
     ORDER BY f.created_at DESC`,
    { userId: req.user.id }
  );
  res.json({ stations: rows.map(toStation) });
});

app.post("/api/favorites/:stationId", requireAuth, async (req, res) => {
  await query(
    `INSERT IGNORE INTO favorites (user_id, station_id)
     VALUES (:userId, :stationId)`,
    { userId: req.user.id, stationId: req.params.stationId }
  );
  res.json({ ok: true });
});

app.delete("/api/favorites/:stationId", requireAuth, async (req, res) => {
  await query(
    `DELETE FROM favorites WHERE user_id = :userId AND station_id = :stationId`,
    { userId: req.user.id, stationId: req.params.stationId }
  );
  res.json({ ok: true });
});

app.get("/api/votes", requireAuth, async (req, res) => {
  const rows = await query("SELECT station_id FROM votes WHERE user_id = :userId", {
    userId: req.user.id
  });
  res.json({ stationIds: rows.map((row) => row.station_id) });
});

app.post("/api/stations/:id/vote", requireAuth, async (req, res) => {
  const stationId = req.params.id;
  const stations = await query("SELECT id FROM stations WHERE id = :id LIMIT 1", { id: stationId });
  if (!stations[0]) {
    res.status(404).json({ error: "站点不存在" });
    return;
  }

  const existing = await query(
    "SELECT station_id FROM votes WHERE user_id = :userId AND station_id = :stationId LIMIT 1",
    { userId: req.user.id, stationId }
  );
  if (existing[0]) {
    await query("DELETE FROM votes WHERE user_id = :userId AND station_id = :stationId", {
      userId: req.user.id,
      stationId
    });
  } else {
    await query("INSERT IGNORE INTO votes (user_id, station_id) VALUES (:userId, :stationId)", {
      userId: req.user.id,
      stationId
    });
  }
  const countRows = await query("SELECT COUNT(*) AS count FROM votes WHERE station_id = :stationId", { stationId });
  res.json({ voted: !existing[0], votes: Number(countRows[0]?.count || 0) });
});

app.get("/api/stations/:id/comments", async (req, res) => {
  const rows = await query(
    `SELECT c.id, c.content, c.created_at, c.user_id, u.name AS user_name
     FROM comments c
     JOIN users u ON u.id = c.user_id
     WHERE c.station_id = :id
     ORDER BY c.created_at DESC
     LIMIT 100`,
    { id: req.params.id }
  );
  res.json({ comments: rows.map(toComment) });
});

app.post("/api/stations/:id/comments", requireAuth, async (req, res) => {
  const content = String(req.body?.content || "").trim().slice(0, 1000);
  if (!content) {
    res.status(400).json({ error: "评论内容不能为空" });
    return;
  }
  const stations = await query("SELECT id FROM stations WHERE id = :id LIMIT 1", { id: req.params.id });
  if (!stations[0]) {
    res.status(404).json({ error: "站点不存在" });
    return;
  }
  const result = await query(
    `INSERT INTO comments (station_id, user_id, content)
     VALUES (:stationId, :userId, :content)`,
    { stationId: req.params.id, userId: req.user.id, content }
  );
  res.status(201).json({
    comment: {
      id: Number(result.insertId),
      content,
      createdAt: new Date().toISOString(),
      userId: req.user.id,
      userName: req.user.name
    }
  });
});

app.delete("/api/comments/:id", requireAuth, async (req, res) => {
  const rows = await query("SELECT id, user_id FROM comments WHERE id = :id LIMIT 1", {
    id: Number(req.params.id)
  });
  const comment = rows[0];
  if (!comment) {
    res.status(404).json({ error: "评论不存在" });
    return;
  }
  if (req.user.role !== "admin" && comment.user_id !== req.user.id) {
    res.status(403).json({ error: "只能删除自己的评论" });
    return;
  }
  await query("DELETE FROM comments WHERE id = :id", { id: comment.id });
  res.json({ ok: true });
});

app.post("/api/submissions", async (req, res) => {
  let submission;
  try {
    submission = normalizeSubmission(req.body);
  } catch (error) {
    res.status(400).json({ error: error.message });
    return;
  }

  const boardRows = await query("SELECT slug FROM boards WHERE slug = :slug LIMIT 1", {
    slug: submission.boardSlug
  });
  if (!boardRows[0]) {
    submission.boardSlug = "official";
  }

  const collected = await query("SELECT id FROM stations WHERE url = :url LIMIT 1", { url: submission.url });
  if (collected[0]) {
    res.status(409).json({ error: "该链接已被收录，无需重复投稿" });
    return;
  }
  const pending = await query(
    "SELECT id FROM submissions WHERE url = :url AND status = 'pending' LIMIT 1",
    { url: submission.url }
  );
  if (pending[0]) {
    res.status(409).json({ error: "该链接已在审核队列中，请耐心等待" });
    return;
  }

  const result = await query(
    `INSERT INTO submissions (name, url, tagline, category, board_slug, contact)
     VALUES (:name, :url, :tagline, :category, :boardSlug, :contact)`,
    submission
  );
  res.status(201).json({ ok: true, id: Number(result.insertId) });
});

app.get("/api/admin/submissions", requireAdmin, async (_req, res) => {
  const rows = await query(
    `SELECT * FROM submissions
     ORDER BY (status = 'pending') DESC, created_at DESC
     LIMIT 200`
  );
  res.json({ submissions: rows.map(toSubmission) });
});

app.post("/api/admin/submissions/:id/review", requireAdmin, async (req, res) => {
  const action = String(req.body?.action || "");
  if (!["approve", "reject"].includes(action)) {
    res.status(400).json({ error: "action 必须是 approve 或 reject" });
    return;
  }

  const rows = await query("SELECT * FROM submissions WHERE id = :id LIMIT 1", {
    id: Number(req.params.id)
  });
  const submission = rows[0];
  if (!submission) {
    res.status(404).json({ error: "投稿不存在" });
    return;
  }
  if (submission.status !== "pending") {
    res.status(400).json({ error: "该投稿已处理过" });
    return;
  }

  if (action === "reject") {
    await query("UPDATE submissions SET status = 'rejected', reviewed_at = NOW() WHERE id = :id", {
      id: submission.id
    });
    res.json({ ok: true, action });
    return;
  }

  const collected = await query("SELECT id FROM stations WHERE url = :url LIMIT 1", { url: submission.url });
  if (collected[0]) {
    await query("UPDATE submissions SET status = 'approved', reviewed_at = NOW() WHERE id = :id", {
      id: submission.id
    });
    res.json({ ok: true, action, duplicate: true });
    return;
  }

  const station = normalizeStation({
    id: `site_${crypto.randomUUID().slice(0, 8)}`,
    name: submission.name,
    url: submission.url,
    tagline: submission.tagline || submission.name,
    description: submission.tagline || submission.name,
    category: submission.category,
    boardSlug: submission.board_slug,
    tags: [submission.category || "用户投稿"],
    models: [],
    security: [],
    useCases: [],
    region: "Global",
    latency: 0,
    status: "online",
    pricing: "待补充",
    launchLabel: "访问站点",
    icon: "ServerCog",
    accent: "blue",
    score: 80,
    apiShape: "未知",
    docs: submission.url
  });
  await upsertStation(station);
  await query("UPDATE submissions SET status = 'approved', reviewed_at = NOW() WHERE id = :id", {
    id: submission.id
  });
  res.json({ ok: true, action, station });
});

app.get("/api/admin/backup", requireAdmin, async (_req, res) => {
  const [rows, boardRows] = await Promise.all([
    query(
      `SELECT s.*, b.kind AS board_kind, b.name AS board_name
       FROM stations s
       LEFT JOIN boards b ON b.slug = s.board_slug
       ORDER BY s.sort_order ASC, s.featured DESC, s.score DESC, s.name ASC`
    ),
    query("SELECT * FROM boards ORDER BY sort_order ASC, slug ASC")
  ]);
  res.json({
    format: backupFormat,
    version: backupVersion,
    exportedAt: new Date().toISOString(),
    boards: boardRows.map(toBackupBoard),
    stations: rows.map(toBackupStation)
  });
});

app.get("/api/admin/backup/sql", requireAdmin, async (_req, res) => {
  const [rows, boardRows] = await Promise.all([
    query("SELECT * FROM stations ORDER BY sort_order ASC, featured DESC, score DESC, name ASC"),
    query("SELECT * FROM boards ORDER BY sort_order ASC, slug ASC")
  ]);
  const exportedAt = new Date().toISOString();
  res.json({
    exportedAt,
    boards: boardRows.length,
    stations: rows.length,
    sql: createSqlBackup(rows.map(toStation), boardRows.map(toBoard), exportedAt)
  });
});

app.post("/api/admin/backup/full-encrypted", requireAdmin, async (req, res) => {
  let passphrase;
  try {
    passphrase = validateBackupPassphrase(req.body?.passphrase);
  } catch (error) {
    res.status(400).json({ error: error.message });
    return;
  }

  const [users, stations, favorites, boards, comments, votes] = await Promise.all([
    query("SELECT id, name, email, password_hash, role, created_at FROM users ORDER BY id ASC"),
    query("SELECT * FROM stations ORDER BY sort_order ASC, id ASC"),
    query(
      `SELECT u.email AS user_email, f.station_id, f.created_at
       FROM favorites f
       JOIN users u ON u.id = f.user_id
       ORDER BY u.email ASC, f.station_id ASC`
    ),
    query("SELECT * FROM boards ORDER BY sort_order ASC, slug ASC"),
    query(
      `SELECT u.email AS user_email, c.station_id, c.content, c.created_at
       FROM comments c
       JOIN users u ON u.id = c.user_id
       ORDER BY u.email ASC, c.id ASC`
    ),
    query(
      `SELECT u.email AS user_email, v.station_id, v.created_at
       FROM votes v
       JOIN users u ON u.id = v.user_id
       ORDER BY u.email ASC, v.station_id ASC`
    )
  ]);
  const exportedAt = new Date().toISOString();
  const payload = {
    format: fullBackupFormat,
    version: fullBackupVersion,
    exportedAt,
    tables: { users, stations, favorites, boards, comments, votes }
  };
  const backup = await encryptBackup(payload, passphrase);
  res.json({
    backup,
    exportedAt,
    counts: {
      users: users.length,
      stations: stations.length,
      favorites: favorites.length,
      boards: boards.length,
      comments: comments.length,
      votes: votes.length
    }
  });
});

app.post("/api/admin/backup/full-encrypted/import", requireAdmin, async (req, res) => {
  let fullBackup;
  try {
    const payload = await decryptBackup(req.body?.backup, req.body?.passphrase);
    fullBackup = normalizeFullBackup(payload);
  } catch (error) {
    res.status(400).json({ error: error.message });
    return;
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await restoreFullBackup(connection, fullBackup);
    await connection.commit();
    res.json({ ok: true, counts: fullBackup.counts });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
});

app.post("/api/admin/backup/import", requireAdmin, async (req, res) => {
  let backup;
  try {
    backup = normalizeBackup(req.body);
  } catch (error) {
    res.status(400).json({ error: error.message });
    return;
  }

  const boardRows = await query("SELECT slug FROM boards");
  const databaseBoardSlugs = new Set(boardRows.map((row) => row.slug));
  const backupBoardSlugs = new Set(backup.boards.map((board) => board.slug));
  const missingBoard = backup.stations.find(
    (station) => !backupBoardSlugs.has(station.boardSlug) && !databaseBoardSlugs.has(station.boardSlug)
  );
  if (missingBoard) {
    res.status(400).json({ error: `站点 ${missingBoard.id} 引用的板块 ${missingBoard.boardSlug} 不存在` });
    return;
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    for (const board of backup.boards) {
      await upsertBoard(board, (sql, params) => connection.execute(sql, params));
    }
    for (const station of backup.stations) {
      await upsertStation(station, (sql, params) => connection.execute(sql, params));
    }
    await connection.commit();
    res.json({ ok: true, imported: backup.stations.length, boards: backup.boards.length });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
});

app.post("/api/admin/stations", requireAdmin, async (req, res) => {
  const station = normalizeStation(req.body);
  if (!station.sortOrder) {
    station.sortOrder = await getNextSortOrder();
  }
  await upsertStation(station);
  res.status(201).json({ station });
});

app.put("/api/admin/stations/order", requireAdmin, async (req, res) => {
  const ids = Array.isArray(req.body?.ids)
    ? req.body.ids.map((id) => String(id || "").trim()).filter(Boolean)
    : [];

  if (!ids.length) {
    res.status(400).json({ error: "排序列表不能为空" });
    return;
  }

  const uniqueIds = [...new Set(ids)];
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    for (const [index, id] of uniqueIds.entries()) {
      await connection.execute("UPDATE stations SET sort_order = ? WHERE id = ?", [(index + 1) * 10, id]);
    }
    await connection.commit();
    res.json({ ok: true });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
});

app.put("/api/admin/stations/:id", requireAdmin, async (req, res) => {
  const station = normalizeStation({ ...req.body, id: req.params.id });
  await upsertStation(station);
  res.json({ station });
});

app.delete("/api/admin/stations/:id", requireAdmin, async (req, res) => {
  await query("DELETE FROM stations WHERE id = :id", { id: req.params.id });
  res.json({ ok: true });
});

// 托管前端打包产物（web/dist），这样一个 Node 进程即可同时提供页面和接口
const webDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../web/dist");
const webIndex = path.join(webDist, "index.html");

if (fs.existsSync(webIndex)) {
  app.use(express.static(webDist));
  // 前端路由（如 /oauth/callback）回退到 index.html；/api 和缺失的静态文件仍返回 404
  app.use((req, res, next) => {
    const isApi = req.path === "/api" || req.path.startsWith("/api/");
    if ((req.method !== "GET" && req.method !== "HEAD") || isApi || path.extname(req.path)) {
      return next();
    }
    res.sendFile(webIndex);
  });
}

app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(500).json({ error: error.message || "服务异常" });
});

bootstrap().catch((error) => {
  console.error(error);
  process.exit(1);
});

process.on("SIGINT", async () => {
  await pool.end();
  process.exit(0);
});

async function bootstrap() {
  await ensureBoards();
  await ensureCommunityTables();
  await ensureStationColumns();
  app.listen(port, () => {
    console.log(`API server listening on http://localhost:${port}`);
  });
  startProbeScheduler(query);
}

async function ensureBoards() {
  await query(
    `CREATE TABLE IF NOT EXISTS boards (
      slug VARCHAR(60) NOT NULL,
      name VARCHAR(80) NOT NULL,
      description VARCHAR(255) NOT NULL DEFAULT '',
      icon VARCHAR(80) NOT NULL DEFAULT 'LayoutGrid',
      kind ENUM('relay', 'directory') NOT NULL DEFAULT 'directory',
      sort_order INT UNSIGNED NOT NULL DEFAULT 0,
      enabled BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (slug)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
  );
  for (const [index, board] of defaultBoards.entries()) {
    await upsertBoard({ ...board, sortOrder: board.sortOrder || (index + 1) * 10 });
  }

  const stationColumns = await query(
    `SELECT COLUMN_NAME
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'stations'
       AND COLUMN_NAME = 'board_slug'`
  );
  if (!stationColumns.length) {
    await query("ALTER TABLE stations ADD COLUMN board_slug VARCHAR(60) NOT NULL DEFAULT 'relay' AFTER cdk_url");
  }

  const constraints = await query(
    `SELECT CONSTRAINT_NAME
     FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
     WHERE CONSTRAINT_SCHEMA = DATABASE()
       AND TABLE_NAME = 'stations'
       AND CONSTRAINT_NAME = 'stations_board_fk'`
  );
  if (!constraints.length) {
    await query(
      `ALTER TABLE stations
       ADD CONSTRAINT stations_board_fk
       FOREIGN KEY (board_slug) REFERENCES boards (slug)
       ON DELETE RESTRICT ON UPDATE CASCADE`
    );
  }
}

async function ensureStationColumns() {
  const columns = await query(
    `SELECT COLUMN_NAME
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'stations'
       AND COLUMN_NAME IN ('api_endpoint', 'cdk_url', 'icon_url', 'last_checked_at', 'status_error', 'sort_order', 'click_count', 'supports_checkin', 'checkin_quota', 'model_links')`
  );
  const existing = new Set(columns.map((column) => column.COLUMN_NAME));

  if (!existing.has("api_endpoint")) {
    await query("ALTER TABLE stations ADD COLUMN api_endpoint VARCHAR(500) NOT NULL DEFAULT '' AFTER url");
    await query("UPDATE stations SET api_endpoint = url WHERE api_endpoint = ''");
  }
  if (!existing.has("cdk_url")) {
    await query("ALTER TABLE stations ADD COLUMN cdk_url VARCHAR(500) NULL AFTER api_endpoint");
  }
  if (!existing.has("icon_url")) {
    await query("ALTER TABLE stations ADD COLUMN icon_url VARCHAR(500) NULL AFTER icon");
  }
  if (!existing.has("last_checked_at")) {
    await query("ALTER TABLE stations ADD COLUMN last_checked_at DATETIME NULL AFTER status");
  }
  if (!existing.has("status_error")) {
    await query("ALTER TABLE stations ADD COLUMN status_error VARCHAR(255) NULL AFTER last_checked_at");
  }
  if (!existing.has("sort_order")) {
    await query("ALTER TABLE stations ADD COLUMN sort_order INT UNSIGNED NOT NULL DEFAULT 0 AFTER featured");
    await initializeSortOrder();
  }
  if (!existing.has("click_count")) {
    await query("ALTER TABLE stations ADD COLUMN click_count INT UNSIGNED NOT NULL DEFAULT 0 AFTER sort_order");
  }
  if (!existing.has("supports_checkin")) {
    await query("ALTER TABLE stations ADD COLUMN supports_checkin BOOLEAN NOT NULL DEFAULT FALSE AFTER click_count");
  }
  if (!existing.has("checkin_quota")) {
    await query("ALTER TABLE stations ADD COLUMN checkin_quota VARCHAR(120) NOT NULL DEFAULT '' AFTER supports_checkin");
  }
  if (!existing.has("model_links")) {
    await query("ALTER TABLE stations ADD COLUMN model_links JSON NULL AFTER models");
  }
}

async function ensureCommunityTables() {
  await query(
    `CREATE TABLE IF NOT EXISTS comments (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT,
      station_id VARCHAR(80) NOT NULL,
      user_id INT UNSIGNED NOT NULL,
      content VARCHAR(1000) NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      KEY comments_station_idx (station_id),
      CONSTRAINT comments_station_fk FOREIGN KEY (station_id) REFERENCES stations (id) ON DELETE CASCADE,
      CONSTRAINT comments_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
  );
  await query(
    `CREATE TABLE IF NOT EXISTS votes (
      user_id INT UNSIGNED NOT NULL,
      station_id VARCHAR(80) NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, station_id),
      CONSTRAINT votes_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
      CONSTRAINT votes_station_fk FOREIGN KEY (station_id) REFERENCES stations (id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
  );
  await query(
    `CREATE TABLE IF NOT EXISTS submissions (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT,
      name VARCHAR(160) NOT NULL,
      url VARCHAR(500) NOT NULL,
      tagline VARCHAR(255) NOT NULL DEFAULT '',
      category VARCHAR(80) NOT NULL DEFAULT '未分类',
      board_slug VARCHAR(60) NOT NULL DEFAULT 'official',
      contact VARCHAR(160) NOT NULL DEFAULT '',
      status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      reviewed_at DATETIME NULL,
      PRIMARY KEY (id),
      KEY submissions_status_idx (status),
      CONSTRAINT submissions_board_fk FOREIGN KEY (board_slug) REFERENCES boards (slug) ON DELETE RESTRICT
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
  );
}

async function initializeSortOrder() {
  const rows = await query("SELECT id FROM stations ORDER BY featured DESC, score DESC, name ASC");
  for (const [index, row] of rows.entries()) {
    await query("UPDATE stations SET sort_order = :sortOrder WHERE id = :id", {
      id: row.id,
      sortOrder: (index + 1) * 10
    });
  }
}

async function getNextSortOrder() {
  const rows = await query("SELECT COALESCE(MAX(sort_order), 0) + 10 AS sort_order FROM stations");
  return Number(rows[0]?.sort_order || 10);
}

function signUser(user) {
  return jwt.sign(publicUser(user), jwtSecret, { expiresIn: "7d" });
}

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role
  };
}

function isOauthConfigured() {
  return Boolean(oauthIssuerUrl && oauthClientId && oauthClientSecret && oauthRedirectUri);
}

function trimTrailingSlash(value) {
  return String(value || "").replace(/\/+$/, "");
}

async function exchangeOAuthCode(code, codeVerifier) {
  const response = await fetch(`${oauthIssuerUrl}/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${oauthClientId}:${oauthClientSecret}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: oauthRedirectUri,
      code_verifier: codeVerifier
    })
  });

  const data = await readJsonResponse(response);
  if (!response.ok) {
    throw new Error(data.error_description || data.error || "OAuth 授权码换取令牌失败");
  }
  if (!data.access_token) {
    throw new Error("OAuth token 响应缺少 access_token");
  }
  return data;
}

async function fetchOAuthProfile(accessToken) {
  const response = await fetch(`${oauthIssuerUrl}/oauth2/userinfo`, {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const data = await readJsonResponse(response);
  if (!response.ok) {
    throw new Error(data.error_description || data.error || "OAuth 用户资料获取失败");
  }
  if (!data.email) {
    throw new Error("OAuth 用户资料缺少 email，确认客户端 scope 包含 email");
  }
  return data;
}

async function readJsonResponse(response) {
  const text = await response.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return { error: text };
  }
}

async function findOrCreateOAuthUser(profile) {
  const email = String(profile.email || "").trim().toLowerCase();
  const name = String(profile.name || profile.preferred_username || profile.username || email).trim();
  const users = await query("SELECT * FROM users WHERE email = :email LIMIT 1", { email });
  if (users[0]) {
    return users[0];
  }

  const passwordHash = await bcrypt.hash(crypto.randomUUID(), 10);
  await query(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES (:name, :email, :passwordHash, 'user')`,
    {
      name,
      email,
      passwordHash
    }
  );

  const created = await query("SELECT * FROM users WHERE email = :email LIMIT 1", { email });
  return created[0];
}

function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) {
    res.status(401).json({ error: "请先登录" });
    return;
  }
  try {
    req.user = jwt.verify(token, jwtSecret);
    next();
  } catch {
    res.status(401).json({ error: "登录已过期" });
  }
}

function requireAdmin(req, res, next) {
  requireAuth(req, res, () => {
    if (req.user.role !== "admin") {
      res.status(403).json({ error: "只有管理员可以访问管理页" });
      return;
    }
    next();
  });
}

function parseJson(value) {
  if (Array.isArray(value)) return value;
  if (!value) return [];
  if (typeof value === "string") {
    try {
      return JSON.parse(value);
    } catch {
      return value
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);
    }
  }
  return [];
}

function toStation(row) {
  const boardSlug = row.board_slug || "relay";
  return {
    id: row.id,
    name: row.name,
    tagline: row.tagline,
    description: row.description,
    url: row.url,
    apiEndpoint: row.api_endpoint || row.url,
    cdkUrl: row.cdk_url || "",
    boardSlug,
    boardKind: row.board_kind || (boardSlug === "relay" ? "relay" : "directory"),
    boardName: row.board_name || (boardSlug === "relay" ? "中转站" : boardSlug),
    category: row.category,
    tags: parseJson(row.tags),
    models: parseJson(row.models),
    modelLinks: parseModelLinks(row.model_links),
    region: row.region,
    latency: Number(row.latency),
    uptime: row.uptime,
    status: row.status,
    lastCheckedAt: formatDate(row.last_checked_at),
    statusError: row.status_error || null,
    security: parseJson(row.security),
    pricing: row.pricing,
    launchLabel: row.launch_label,
    icon: row.icon,
    iconUrl: row.icon_url || "",
    accent: row.accent,
    featured: Boolean(row.featured),
    sortOrder: Number(row.sort_order || 0),
    clickCount: Number(row.click_count || 0),
    votes: Number(row.vote_count || 0),
    createdAt: formatDate(row.created_at),
    supportsCheckin: Boolean(row.supports_checkin),
    checkinQuota: row.checkin_quota || "",
    score: Number(row.score),
    apiShape: row.api_shape,
    useCases: parseJson(row.use_cases),
    docs: row.docs
  };
}

function toBackupStation(row) {
  const { lastCheckedAt, statusError, ...station } = toStation(row);
  return station;
}

function toBoard(row) {
  return {
    slug: row.slug,
    name: row.name,
    description: row.description || "",
    icon: row.icon || "LayoutGrid",
    kind: row.kind,
    sortOrder: Number(row.sort_order || 0),
    enabled: Boolean(row.enabled),
    entryCount: Number(row.entry_count || 0)
  };
}

function toBackupBoard(row) {
  const { entryCount, ...board } = toBoard(row);
  return board;
}

function boardListSql(includeDisabled) {
  return `SELECT b.*, (SELECT COUNT(*) FROM stations s WHERE s.board_slug = b.slug) AS entry_count
     FROM boards b
     ${includeDisabled ? "" : "WHERE b.enabled = 1"}
     ORDER BY b.sort_order ASC, b.name ASC`;
}

function normalizeBoard(input) {
  const board = {
    slug: String(input.slug || "").trim().toLowerCase(),
    name: String(input.name || "").trim(),
    description: String(input.description || "").trim().slice(0, 255),
    icon: String(input.icon || "LayoutGrid").trim(),
    kind: boardKinds.includes(input.kind) ? input.kind : "directory",
    sortOrder: Number(input.sortOrder || 0),
    enabled: input.enabled === undefined ? true : Boolean(input.enabled)
  };
  if (!/^[a-z0-9][a-z0-9-]{0,59}$/.test(board.slug)) {
    throw new Error("板块标识只能包含小写字母、数字和中划线，且以字母或数字开头");
  }
  if (!board.name) {
    throw new Error("板块名称不能为空");
  }
  return board;
}

async function upsertBoard(board, execute = query) {
  await execute(
    `INSERT INTO boards (slug, name, description, icon, kind, sort_order, enabled)
     VALUES (:slug, :name, :description, :icon, :kind, :sortOrder, :enabled)
     ON DUPLICATE KEY UPDATE
       name = VALUES(name), description = VALUES(description), icon = VALUES(icon),
       kind = VALUES(kind), sort_order = VALUES(sort_order), enabled = VALUES(enabled)`,
    { ...board, enabled: board.enabled ? 1 : 0 }
  );
}

function toComment(row) {
  return {
    id: Number(row.id),
    content: row.content,
    createdAt: formatDate(row.created_at),
    userId: Number(row.user_id),
    userName: row.user_name
  };
}

function toSubmission(row) {
  return {
    id: Number(row.id),
    name: row.name,
    url: row.url,
    tagline: row.tagline || "",
    category: row.category,
    boardSlug: row.board_slug,
    contact: row.contact || "",
    status: row.status,
    createdAt: formatDate(row.created_at),
    reviewedAt: formatDate(row.reviewed_at)
  };
}

function normalizeSubmission(input) {
  const submission = {
    name: String(input?.name || "").trim().slice(0, 160),
    url: normalizeExternalUrl(input?.url),
    tagline: String(input?.tagline || "").trim().slice(0, 255),
    category: String(input?.category || "未分类").trim().slice(0, 80) || "未分类",
    boardSlug: String(input?.boardSlug || input?.board_slug || "official").trim().toLowerCase(),
    contact: String(input?.contact || "").trim().slice(0, 160)
  };
  if (!submission.name) throw new Error("站点名称不能为空");
  if (!submission.url) throw new Error("站点链接无效，需要 http(s) 地址");
  return submission;
}

function toStationStatus(row) {
  return {
    id: row.id,
    latency: Number(row.latency),
    status: row.status,
    lastCheckedAt: formatDate(row.last_checked_at),
    statusError: row.status_error || null
  };
}

function formatDate(value) {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  return new Date(value).toISOString();
}

function normalizeStation(input) {
  const station = {
    id: String(input.id || "").trim(),
    name: String(input.name || "").trim(),
    tagline: String(input.tagline || "").trim(),
    description: String(input.description || "").trim(),
    url: String(input.url || "").trim(),
    apiEndpoint: String(input.apiEndpoint || input.api_endpoint || input.url || "").trim(),
    cdkUrl: String(input.cdkUrl || input.cdk_url || "").trim(),
    boardSlug: String(input.boardSlug || input.board_slug || "relay").trim().toLowerCase(),
    category: String(input.category || "未分类").trim(),
    tags: parseJson(input.tags),
    models: parseJson(input.models),
    modelLinks: parseModelLinks(input.modelLinks || input.model_links),
    region: String(input.region || "Global").trim(),
    latency: Number(input.latency || 0),
    uptime: String(input.uptime || "99.9%").trim(),
    status: ["online", "degraded", "offline"].includes(input.status) ? input.status : "online",
    security: parseJson(input.security),
    pricing: String(input.pricing || "待定").trim(),
    launchLabel: String(input.launchLabel || input.launch_label || "点击直达").trim(),
    icon: String(input.icon || "ServerCog").trim(),
    iconUrl: String(input.iconUrl || input.icon_url || "").trim(),
    accent: String(input.accent || "blue").trim(),
    featured: Boolean(input.featured),
    sortOrder: Number(input.sortOrder || input.sort_order || 0),
    clickCount: Number(input.clickCount || input.click_count || 0),
    supportsCheckin: Boolean(input.supportsCheckin || input.supports_checkin),
    checkinQuota: String(input.checkinQuota || input.checkin_quota || "").trim(),
    score: Number(input.score || 0),
    apiShape: String(input.apiShape || input.api_shape || "API").trim(),
    useCases: parseJson(input.useCases || input.use_cases),
    docs: String(input.docs || input.url || "").trim()
  };

  if (!station.id || !station.name || !station.url) {
    throw new Error("id、名称和直达链接不能为空");
  }
  if (!/^[a-z0-9][a-z0-9-]{0,59}$/.test(station.boardSlug)) {
    throw new Error("板块标识无效");
  }
  return station;
}

function normalizeBackup(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("备份文件必须是 JSON 对象");
  }
  if (input.format !== backupFormat) {
    throw new Error("不是 AzureKiln AI Hub 备份文件");
  }
  if (input.version !== backupVersion) {
    throw new Error(`不支持的备份版本：${String(input.version ?? "未知")}`);
  }
  if (!Array.isArray(input.stations)) {
    throw new Error("备份文件缺少 stations 配置列表");
  }
  if (input.stations.length > maxBackupStations) {
    throw new Error(`单次最多导入 ${maxBackupStations} 个站点`);
  }

  const stations = input.stations.map((item, index) => {
    try {
      const station = normalizeStation(item);
      if (!station.sortOrder) station.sortOrder = (index + 1) * 10;
      return station;
    } catch (error) {
      throw new Error(`第 ${index + 1} 个站点配置无效：${error.message}`);
    }
  });
  const ids = stations.map((station) => station.id);
  if (new Set(ids).size !== ids.length) {
    throw new Error("备份文件包含重复的站点 ID");
  }

  const boards = normalizeBackupBoards(input.boards);
  const boardSlugs = new Set(boards.map((board) => board.slug));
  const missingBoard = stations.find(
    (station) => station.boardSlug !== "relay" && !boardSlugs.has(station.boardSlug)
  );
  if (missingBoard) {
    throw new Error(`站点 ${missingBoard.id} 引用的板块 ${missingBoard.boardSlug} 不存在，备份需包含该板块`);
  }

  return { stations, boards };
}

function normalizeBackupBoards(input) {
  if (input === undefined || input === null) return [];
  if (!Array.isArray(input)) {
    throw new Error("备份文件中的板块配置列表无效");
  }
  if (input.length > maxBackupBoards) {
    throw new Error(`单次最多导入 ${maxBackupBoards} 个板块`);
  }

  const boards = input.map((item, index) => {
    try {
      return normalizeBoard(item);
    } catch (error) {
      throw new Error(`第 ${index + 1} 个板块配置无效：${error.message}`);
    }
  });
  const slugs = boards.map((board) => board.slug);
  if (new Set(slugs).size !== slugs.length) {
    throw new Error("备份文件包含重复的板块标识");
  }
  return boards;
}

function createSqlBackup(stations, boards, exportedAt) {
  const columns = [
    ["id", "id"],
    ["name", "name"],
    ["tagline", "tagline"],
    ["description", "description"],
    ["url", "url"],
    ["api_endpoint", "apiEndpoint"],
    ["cdk_url", "cdkUrl"],
    ["board_slug", "boardSlug"],
    ["category", "category"],
    ["tags", "tags"],
    ["models", "models"],
    ["model_links", "modelLinks"],
    ["region", "region"],
    ["latency", "latency"],
    ["uptime", "uptime"],
    ["status", "status"],
    ["security", "security"],
    ["pricing", "pricing"],
    ["launch_label", "launchLabel"],
    ["icon", "icon"],
    ["icon_url", "iconUrl"],
    ["accent", "accent"],
    ["featured", "featured"],
    ["sort_order", "sortOrder"],
    ["click_count", "clickCount"],
    ["supports_checkin", "supportsCheckin"],
    ["checkin_quota", "checkinQuota"],
    ["score", "score"],
    ["api_shape", "apiShape"],
    ["use_cases", "useCases"],
    ["docs", "docs"]
  ];
  const jsonKeys = new Set(["tags", "models", "modelLinks", "security", "useCases"]);
  const booleanKeys = new Set(["featured", "supportsCheckin"]);
  const columnSql = columns.map(([column]) => `\`${column}\``).join(", ");
  const updateSql = columns
    .slice(1)
    .map(([column]) => `\`${column}\` = VALUES(\`${column}\`)`)
    .join(", ");
  const statements = stations.map((station) => {
    const values = columns.map(([, key]) => {
      if (jsonKeys.has(key)) return escapeSqlValue(JSON.stringify(station[key] || []));
      if (booleanKeys.has(key)) return station[key] ? "1" : "0";
      return escapeSqlValue(station[key] ?? "");
    });
    return `INSERT INTO \`stations\` (${columnSql})\nVALUES (${values.join(", ")})\nON DUPLICATE KEY UPDATE ${updateSql};`;
  });

  const boardColumns = [
    ["slug", "slug"],
    ["name", "name"],
    ["description", "description"],
    ["icon", "icon"],
    ["kind", "kind"],
    ["sort_order", "sortOrder"],
    ["enabled", "enabled"]
  ];
  const boardColumnSql = boardColumns.map(([column]) => `\`${column}\``).join(", ");
  const boardUpdateSql = boardColumns
    .slice(1)
    .map(([column]) => `\`${column}\` = VALUES(\`${column}\`)`)
    .join(", ");
  const boardStatements = boards.map((board) => {
    const values = boardColumns.map(([column, key]) => {
      if (column === "enabled") return board[key] ? "1" : "0";
      return escapeSqlValue(board[key] ?? "");
    });
    return `INSERT INTO \`boards\` (${boardColumnSql})\nVALUES (${values.join(", ")})\nON DUPLICATE KEY UPDATE ${boardUpdateSql};`;
  });

  return [
    "-- AzureKiln AI Hub stations configuration backup",
    `-- Exported at: ${exportedAt}`,
    `-- Boards: ${boards.length}`,
    `-- Stations: ${stations.length}`,
    "SET NAMES utf8mb4;",
    "START TRANSACTION;",
    "",
    boardStatements.join("\n\n"),
    "",
    statements.join("\n\n"),
    "",
    "COMMIT;",
    ""
  ].join("\n");
}

function normalizeFullBackup(payload) {
  if (
    !payload ||
    payload.format !== fullBackupFormat ||
    payload.version !== fullBackupVersion ||
    !payload.tables ||
    !Array.isArray(payload.tables.users) ||
    !Array.isArray(payload.tables.stations) ||
    !Array.isArray(payload.tables.favorites)
  ) {
    throw new Error("加密文件中的全量备份格式无效");
  }
  if (payload.tables.users.length > 10000 || payload.tables.stations.length > maxBackupStations) {
    throw new Error("全量备份中的记录数量超过限制");
  }

  let boards = [];
  if (payload.tables.boards !== undefined) {
    try {
      boards = normalizeBackupBoards(payload.tables.boards);
    } catch (error) {
      throw new Error(`全量备份中的板块配置无效：${error.message}`);
    }
  } else {
    boards = defaultBoards.map((board) => normalizeBoard(board));
  }

  const users = payload.tables.users.map((row, index) => {
    const user = {
      name: String(row?.name || "").trim(),
      email: String(row?.email || "").trim().toLowerCase(),
      passwordHash: String(row?.password_hash || ""),
      role: row?.role === "admin" ? "admin" : "user",
      createdAt: parseBackupDate(row?.created_at, new Date())
    };
    if (!user.name || !user.email.includes("@") || !user.passwordHash) {
      throw new Error(`全量备份中的第 ${index + 1} 个用户无效`);
    }
    return user;
  });
  const emails = users.map((user) => user.email);
  if (new Set(emails).size !== emails.length) throw new Error("全量备份包含重复的用户邮箱");
  if (!users.some((user) => user.role === "admin")) throw new Error("全量备份中至少需要一个管理员账号");

  const stationRecords = payload.tables.stations.map((row, index) => {
    try {
      return {
        station: normalizeStation(toStation(row)),
        createdAt: parseBackupDate(row?.created_at, new Date()),
        updatedAt: parseBackupDate(row?.updated_at, new Date()),
        lastCheckedAt: parseBackupDate(row?.last_checked_at, null),
        statusError: row?.status_error ? String(row.status_error).slice(0, 255) : null
      };
    } catch (error) {
      throw new Error(`全量备份中的第 ${index + 1} 个站点无效：${error.message}`);
    }
  });
  const stationIds = stationRecords.map((record) => record.station.id);
  if (new Set(stationIds).size !== stationIds.length) throw new Error("全量备份包含重复的站点 ID");

  const boardSlugs = new Set(boards.map((board) => board.slug));
  const missingBoard = stationRecords.find((record) => !boardSlugs.has(record.station.boardSlug));
  if (missingBoard) {
    throw new Error(`全量备份中的站点 ${missingBoard.station.id} 引用了不存在的板块 ${missingBoard.station.boardSlug}`);
  }

  const emailSet = new Set(emails);
  const stationIdSet = new Set(stationIds);
  const favorites = payload.tables.favorites.map((row, index) => {
    const favorite = {
      userEmail: String(row?.user_email || "").trim().toLowerCase(),
      stationId: String(row?.station_id || "").trim(),
      createdAt: parseBackupDate(row?.created_at, new Date())
    };
    if (!emailSet.has(favorite.userEmail) || !stationIdSet.has(favorite.stationId)) {
      throw new Error(`全量备份中的第 ${index + 1} 条收藏关系无效`);
    }
    return favorite;
  });

  // comments/votes 是 v1 备份的可选表，旧备份缺失时按空处理。
  let commentRecords = [];
  if (payload.tables.comments !== undefined) {
    if (!Array.isArray(payload.tables.comments)) throw new Error("全量备份中的评论列表无效");
    if (payload.tables.comments.length > 20000) throw new Error("全量备份中的评论数量超过限制");
    commentRecords = payload.tables.comments.map((row, index) => {
      const comment = {
        userEmail: String(row?.user_email || "").trim().toLowerCase(),
        stationId: String(row?.station_id || "").trim(),
        content: String(row?.content || "").trim().slice(0, 1000),
        createdAt: parseBackupDate(row?.created_at, new Date())
      };
      if (!emailSet.has(comment.userEmail) || !stationIdSet.has(comment.stationId) || !comment.content) {
        throw new Error(`全量备份中的第 ${index + 1} 条评论无效`);
      }
      return comment;
    });
  }

  let voteRecords = [];
  if (payload.tables.votes !== undefined) {
    if (!Array.isArray(payload.tables.votes)) throw new Error("全量备份中的点赞列表无效");
    if (payload.tables.votes.length > 50000) throw new Error("全量备份中的点赞数量超过限制");
    voteRecords = payload.tables.votes.map((row, index) => {
      const vote = {
        userEmail: String(row?.user_email || "").trim().toLowerCase(),
        stationId: String(row?.station_id || "").trim(),
        createdAt: parseBackupDate(row?.created_at, new Date())
      };
      if (!emailSet.has(vote.userEmail) || !stationIdSet.has(vote.stationId)) {
        throw new Error(`全量备份中的第 ${index + 1} 条点赞关系无效`);
      }
      return vote;
    });
  }

  return {
    users,
    boards,
    stationRecords,
    favorites,
    comments: commentRecords,
    votes: voteRecords,
    counts: {
      users: users.length,
      boards: boards.length,
      stations: stationRecords.length,
      favorites: favorites.length,
      comments: commentRecords.length,
      votes: voteRecords.length
    }
  };
}

async function restoreFullBackup(connection, backup) {
  for (const user of backup.users) {
    await connection.execute(
      `INSERT INTO users (name, email, password_hash, role, created_at)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         name = VALUES(name), password_hash = VALUES(password_hash), role = VALUES(role)`,
      [user.name, user.email, user.passwordHash, user.role, user.createdAt]
    );
  }

  for (const board of backup.boards) {
    await upsertBoard(board, (sql, params) => connection.execute(sql, params));
  }

  for (const record of backup.stationRecords) {
    await upsertStation(record.station, (sql, params) => connection.execute(sql, params));
    await connection.execute(
      `UPDATE stations
       SET created_at = ?, updated_at = ?, last_checked_at = ?, status_error = ?
       WHERE id = ?`,
      [record.createdAt, record.updatedAt, record.lastCheckedAt, record.statusError, record.station.id]
    );
  }

  for (const user of backup.users) {
    await connection.execute(
      `DELETE f FROM favorites f
       JOIN users u ON u.id = f.user_id
       WHERE u.email = ?`,
      [user.email]
    );
    await connection.execute(
      `DELETE c FROM comments c
       JOIN users u ON u.id = c.user_id
       WHERE u.email = ?`,
      [user.email]
    );
    await connection.execute(
      `DELETE v FROM votes v
       JOIN users u ON u.id = v.user_id
       WHERE u.email = ?`,
      [user.email]
    );
  }
  for (const favorite of backup.favorites) {
    await connection.execute(
      `INSERT INTO favorites (user_id, station_id, created_at)
       SELECT id, ?, ? FROM users WHERE email = ?
       ON DUPLICATE KEY UPDATE created_at = VALUES(created_at)`,
      [favorite.stationId, favorite.createdAt, favorite.userEmail]
    );
  }
  for (const comment of backup.comments || []) {
    await connection.execute(
      `INSERT INTO comments (station_id, user_id, content, created_at)
       SELECT ?, id, ?, ? FROM users WHERE email = ?`,
      [comment.stationId, comment.content, comment.createdAt, comment.userEmail]
    );
  }
  for (const vote of backup.votes || []) {
    await connection.execute(
      `INSERT IGNORE INTO votes (user_id, station_id, created_at)
       SELECT id, ?, ? FROM users WHERE email = ?`,
      [vote.stationId, vote.createdAt, vote.userEmail]
    );
  }

  const [adminRows] = await connection.execute("SELECT COUNT(*) AS count FROM users WHERE role = 'admin'");
  if (!Number(adminRows[0]?.count)) throw new Error("恢复后没有可用的管理员账号");
}

function parseBackupDate(value, fallback) {
  if (!value) return fallback;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) throw new Error("备份中包含无效日期");
  return date;
}

async function upsertStation(station, execute = query) {
  await execute(
    `INSERT INTO stations (
      id, name, tagline, description, url, api_endpoint, cdk_url, board_slug, category, tags, models, model_links, region,
      latency, uptime, status, security, pricing, launch_label, icon, icon_url, accent,
      featured, sort_order, click_count, supports_checkin, checkin_quota, score, api_shape, use_cases, docs
    ) VALUES (
      :id, :name, :tagline, :description, :url, :apiEndpoint, :cdkUrl, :boardSlug, :category, :tags,
      :models, :modelLinks, :region, :latency, :uptime, :status,
      :security, :pricing, :launchLabel, :icon, :iconUrl, :accent,
      :featured, :sortOrder, :clickCount, :supportsCheckin, :checkinQuota, :score, :apiShape, :useCases, :docs
    )
    ON DUPLICATE KEY UPDATE
      name = VALUES(name), tagline = VALUES(tagline), description = VALUES(description),
      url = VALUES(url), api_endpoint = VALUES(api_endpoint), cdk_url = VALUES(cdk_url), board_slug = VALUES(board_slug), category = VALUES(category), tags = VALUES(tags),
      models = VALUES(models), model_links = VALUES(model_links), region = VALUES(region), latency = VALUES(latency),
      uptime = VALUES(uptime), status = VALUES(status), security = VALUES(security),
      pricing = VALUES(pricing), launch_label = VALUES(launch_label), icon = VALUES(icon), icon_url = VALUES(icon_url),
      accent = VALUES(accent), featured = VALUES(featured), sort_order = VALUES(sort_order),
      click_count = VALUES(click_count), supports_checkin = VALUES(supports_checkin), checkin_quota = VALUES(checkin_quota),
      score = VALUES(score),
      api_shape = VALUES(api_shape), use_cases = VALUES(use_cases), docs = VALUES(docs)`,
    {
      ...station,
      tags: JSON.stringify(station.tags),
      models: JSON.stringify(station.models),
      modelLinks: JSON.stringify(station.modelLinks),
      security: JSON.stringify(station.security),
      useCases: JSON.stringify(station.useCases),
      featured: station.featured ? 1 : 0,
      supportsCheckin: station.supportsCheckin ? 1 : 0
    }
  );
}

function parseModelLinks(value) {
  return parseJson(value)
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const name = String(item.name || "").trim();
      const url = normalizeExternalUrl(item.url);
      return name && url ? { name, url } : null;
    })
    .filter(Boolean);
}

function normalizeExternalUrl(value) {
  try {
    const url = new URL(String(value || "").trim());
    return ["http:", "https:"].includes(url.protocol) ? url.toString() : "";
  } catch {
    return "";
  }
}
